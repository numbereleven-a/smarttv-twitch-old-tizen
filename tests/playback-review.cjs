#!/usr/bin/env node
'use strict';
// Offline review checks. No dependencies, network requests, or source edits.
// Usage: node review_checks.cjs /path/to/extracted/project [results.json]
// FAIL means the unmodified code does not satisfy the stated behavior.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] || '.');
if (!fs.existsSync(path.join(root, 'app/specific/Play.js'))) {
  console.error('Pass the extracted project directory as the first argument.');
  process.exit(2);
}
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const realHls = require(path.join(root, 'app/thirdparty/hls.js'));
const results = [];
function check(name, fn) {
  try { const evidence = fn(); results.push({name, status: 'PASS', evidence}); }
  catch (error) { results.push({name, status: 'FAIL', error: error.message}); }
}
function env() {
  const stats = {nativePause:0,nativePlay:0,videoPause:0,videoPlay:0,
    destroy:0,stopLoad:0,recover:0,warning:0,prepare:0,drop:0,fallback:0,
    terminal:0,requests:[],logs:[],pendingPrepare:[],pendingReady:[],timers:[],timerDelays:[],intervals:new Map()};
  let intervalId=0;
  const noop = function () {};
  function element(tag) {
    const listeners = {};
    const classes=new Set();
    return {tagName:tag,style:{},classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},listeners,
      currentTime:0,paused:true,readyState:4,duration:600,buffered:{length:0},
      videoWidth:1280,videoHeight:720,
      appendChild:child=>{if(child.id)elements[child.id]=child;},remove:noop,removeAttribute:noop,load:noop,setAttribute:noop,
      getBoundingClientRect:()=>({left:0,top:0,width:1920,height:1080}),
      addEventListener(name, fn) { (listeners[name] ||= []).push(fn); },
      removeEventListener:noop,
      pause() { stats.videoPause++;this.paused=true; },
      play() { stats.videoPlay++;this.paused=false; },
      dispatch(name) { for (const fn of listeners[name] || []) fn.call(this);
        if (typeof this['on'+name] === 'function') this['on'+name](); }
    };
  }
  const elements = {};
  const document = {createElement:element,body:element('body'),
    getElementById:id => (elements[id] ||= element('div')),
    addEventListener:noop,removeEventListener:noop};
  class FakeHls {
    constructor() { this.handlers={}; }
    on(name,fn) { (this.handlers[name] ||= []).push(fn); }
    trigger(name,data) { for (const fn of this.handlers[name] || []) fn(name,data); }
    attachMedia(video) { this.media=video; }
    loadSource(url) { this.url=url; }
    destroy() { stats.destroy++; }
    stopLoad() { stats.stopLoad++; }
    startLoad(position) { this.startPosition=position; }
    recoverMediaError() { stats.recover++; }
  }
  FakeHls.Events=realHls.Events;
  FakeHls.ErrorTypes=realHls.ErrorTypes;
  FakeHls.version=realHls.version;
  FakeHls.isSupported=()=>true;
  FakeHls.isMSESupported=()=>true;
  function XHR() { this.headers={};stats.requests.push(this); }
  XHR.prototype.open=function(method,url) { this.method=method;this.url=url; };
  XHR.prototype.setRequestHeader=function(key,value) {this.headers[key]=value;};
  XHR.prototype.send=function(body) {this.body=body;};
  XHR.prototype.abort=function() {this.aborted=true;};
  XHR.prototype.respond=function(body,status=200) {
    this.readyState=4;this.status=status;this.responseText=body;this.onreadystatechange();
  };
  const c = {document,Hls:FakeHls,Uint8Array,ArrayBuffer,Date,Math,
    console:Object.fromEntries(['log','error','trace','warn'].map(k=>[k,(...args)=>stats.logs.push(args)])),
    XMLHttpRequest:XHR,Main_IsNotBrowser:true,Main_isReleased:false,
    Main_values:{Play_selectedChannel:'channel_a',vodOffset:0},navigator:{onLine:true},
    addEventListener:noop,setTimeout:(fn,delay)=>{stats.timers.push(fn);stats.timerDelays.push(delay);return stats.timers.length;},clearTimeout:noop,
    setInterval:fn=>{stats.intervals.set(++intervalId,fn);return intervalId;},clearInterval:id=>stats.intervals.delete(id),
    getComputedStyle:x=>x.style,PlaybackDiagnostics:noop,
    Main_RandomInt:()=>42,Settings_Obj_default:()=>0,
    Main_startsWith:(a,b)=>a.indexOf(b)===0,Main_A_includes_B:(a,b)=>a.includes(b),
    localStorage:{getItem:()=>null,setItem:noop},
    STR_SOURCE:'source',STR_SPACE:' ',STR_BR:'<br>',STR_WATCHING:'watching',STR_REPLAY:'Replay',STR_RELOAD:'Reload',
    KEY_UP:38,KEY_DOWN:40,
    webapis:{appcommon:{setScreenSaver:noop,AppCommonScreenSaverState:{SCREEN_SAVER_OFF:0,SCREEN_SAVER_ON:1}}},
    PlayClip_isOn:false,PlayClip_streamCheckId:null,PlayClip_PlayerCheck:noop,
    ChatLive_MessagesRunAfterPause:noop,Chat_Init:noop,
    Main_innerHTML:(id,text)=>document.getElementById(id).innerHTML=text,
    Main_textContent:(id,text)=>document.getElementById(id).textContent=text,Main_setItem:noop,
    Main_AddClass:(id,name)=>document.getElementById(id).classList.add(name),
    Main_RemoveClass:(id,name)=>document.getElementById(id).classList.remove(name),
    Main_ShowElement:id=>document.getElementById(id).classList.remove('hide'),
    Main_HideElement:id=>document.getElementById(id).classList.add('hide')
  };
  c.window=c;vm.createContext(c);
  c.PlaybackDiagnostics.error=noop;
  for (const file of ['app/languages/0_Strings.js','app/general/Fmp4TrackIsolation.js','app/general/LegacyFmp4Buffers.js',
                      'app/general/PlayHlsRemux.js','app/general/Fmp4ToTsLoader.js',
                      'app/specific/Play.js','app/specific/PlayVod.js']) {
    vm.runInContext(read(file),c,{filename:file});
  }
  // Only platform/UI boundaries are replaced; each checked function is unmodified.
  for (const name of ['Play_ShowBlackOverlay','Play_HideBlackOverlay','Play_showBufferDialog',
    'Play_HideBufferDialog','Play_SetFullScreen','Play_SetAvplayVisible','Play_SetHlsVisible',
    'Play_loadChat','Play_hidePanel','Play_clearPause','PlayVod_hidePanel','PlayClip_hidePanel']) c[name]=noop;
  c.Play_BufferDialogVisible=()=>false;c.Play_isPanelShown=()=>false;
  c.Play_WarningDialogVisible=()=>false;
  c.Play_isEndDialogVisible=()=>false;
  c.Play_showWarningDialog=()=>stats.warning++;
  c.Play_CheckEndStart=()=>stats.terminal++;
  c.Play_PannelEndStart=()=>stats.terminal++;
  c.Play_PlayEndStart=()=>stats.terminal++;
  c.Play_avplay={stop:noop,close:noop,open:noop,setBufferingParam:noop,setListener:noop,
    getState:()=> 'PLAYING',getCurrentTime:()=>120000,
    pause(){stats.nativePause++;},play(){stats.nativePlay++;},
    prepareAsync(ok,fail){stats.prepare++;stats.pendingPrepare.push(fail);stats.pendingReady.push(ok);}};
  c.Play_avplay_hls_player=element('video');
  c.Play_ProgresBarrElm=element('div');
  return {c,stats,element};
}
const rendition = (name,w,h,codec='avc1.4d401f,mp4a.40.2') =>
  '#EXT-X-MEDIA:TYPE=VIDEO,GROUP-ID="'+name+'",NAME="'+name+'",AUTOSELECT=YES,DEFAULT=NO\n'+
  '#EXT-X-STREAM-INF:BANDWIDTH=3000000,CODECS="'+codec+'",RESOLUTION='+w+'x'+h+',VIDEO="'+name+'"\n'+
  'https://example.invalid/'+name+'/index.m3u8\n';

check('Control: all bundled JavaScript parses in Node (not a Tizen compatibility test)',()=>{
  const files=[];
  function walk(dir) { for(const e of fs.readdirSync(dir,{withFileTypes:true})) {
    const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(f.endsWith('.js'))files.push(f);
  }}
  walk(path.join(root,'app'));
  for(const f of files)new vm.Script(fs.readFileSync(f,'utf8'),{filename:path.relative(root,f)});
  return {files:files.length,hlsVersion:realHls.version};
});
check('Control: LF AVC master is parsed and filtered to FHD',()=>{
  const {c}=env();const q=c.Play_extractQualities('#EXTM3U\n'+rendition('1440p',2560,1440)+rendition('720p',1280,720)+rendition('1080p',1920,1080));
  assert.equal(q.length,2);assert.equal(q[0].resolution,'1920x1080');
  return q.map(x=>x.id);
});
check('R1: native prepare failures must stop retrying or fall back',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_LiveUseHls=false;
  c.Play_StartupRetryUsed=true;
  c.Play_DropOneQuality=()=>stats.drop++;c.Play_UseHlsFallbackLive=()=>stats.fallback++;
  c.Play_PlayNativeLive('https://example.invalid/live.m3u8');
  for(let i=0;i<4&&stats.pendingPrepare.length;i++) {
    stats.pendingPrepare.shift()();
    const timers=stats.timers.splice(0);timers.forEach(fn=>fn());
  }
  assert.ok(stats.drop+stats.fallback+stats.terminal>0,
    `No recovery branch reached after 4 failures: prepare=${stats.prepare}, counter=${c.Play_onPlayerCounter}`);
});
check('R2: native PLAYING must be recognized by the stall watchdog',()=>{
  const {c}=env();assert.equal(c.Play_isIdleOrPlaying(),true,'getState=PLAYING, but Play_isIdleOrPlaying() is false');
});
check('R3a: pause native live must call AVPlay.pause',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_LiveUseHls=false;c.Play_KeyPause(1);
  assert.equal(stats.nativePause,1,`nativePause=${stats.nativePause}, hiddenVideoPause=${stats.videoPause}`);
});
check('R3b: native VOD PLAYING must not be reported as paused',()=>{
  const {c}=env();c.PlayVod_isOn=true;c.PlayVod_useHls=false;
  assert.equal(c.Play_isNotplaying(),false,'Native VOD is PLAYING, but Play_isNotplaying() is true');
});
check('R4: changing VOD HLS quality must bind handlers to the replacement video',()=>{
  const {c}=env();c.PlayVod_isOn=true;c.PlayVod_useHls=true;c.PlayVod_playingUrl='https://example.invalid/vod.m3u8';
  c.PlayVod_onPlayer();const first=c.Play_avplay_hls_player;
  assert.equal(typeof first.listeners.timeupdate[0],'function');
  c.PlayVod_onPlayer();const second=c.Play_avplay_hls_player;
  assert.notEqual(first,second);
  assert.equal(typeof second.listeners.timeupdate[0],'function',`Video replaced; global bound flag=${c.PlayVod_hlsListenerBound}; new ontimeupdate=${typeof second.ontimeupdate}`);
});
check('R5: stopping playback must release or stop the HLS loader',()=>{
  const {c,stats}=env();c.initHLSPlayer();c.Play_offPlayer();
  assert.ok(stats.destroy+stats.stopLoad>0,
    `HLS instance retained=${!!c.hls}; destroy=${stats.destroy}; stopLoad=${stats.stopLoad}; videoPause=${stats.videoPause}`);
});
check('R6: fatal live HLS media error must recover or enter a terminal UI state',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();
  c.hls.trigger(c.Hls.Events.ERROR,{fatal:true,type:c.Hls.ErrorTypes.MEDIA_ERROR,details:'bufferAppendError'});
  assert.ok(stats.recover+stats.destroy+stats.warning+stats.terminal>0,
    'Fatal error only logged: no recovery, destroy, warning, or terminal state');
});
check('R7a: one audio-only rendition must not discard a valid AVC rendition',()=>{
  const {c}=env();const text='#EXTM3U\n'+rendition('720p',1280,720)+
    '#EXT-X-MEDIA:TYPE=VIDEO,GROUP-ID="audio_only",NAME="audio_only"\n'+
    '#EXT-X-STREAM-INF:BANDWIDTH=160000,CODECS="mp4a.40.2",VIDEO="audio_only"\n'+
    'https://example.invalid/audio.m3u8\n';
  const q=c.Play_extractQualities(text);assert.equal(q.length,1);
});
check('R7b: CRLF master playlists must parse like LF',()=>{
  const {c}=env();const text=('#EXTM3U\n'+rendition('720p',1280,720)).replace(/\n/g,'\r\n');
  assert.equal(c.Play_extractQualities(text).length,1,'CRLF playlist yields zero renditions');
});
check('R8: a previous channel token response must be ignored after channel switch',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_isLive=true;
  c.Play_Headers=[];c.Play_live_token='{"channel":"%x"}';
  c.Play_state=c.Play_STATE_LOADING_TOKEN;c.Play_loadDataRequest();
  const oldRequest=stats.requests[0];
  c.Main_values.Play_selectedChannel='channel_b';
  c.Play_state=c.Play_STATE_LOADING_TOKEN;c.Play_tokenResponse=0;c.Play_loadDataRequest();
  oldRequest.respond(JSON.stringify({data:{streamPlaybackAccessToken:{value:'TEST_TOKEN_A',signature:'TEST_SIG_A'}}}));
  const last=stats.requests[stats.requests.length-1];
  assert.equal(stats.requests.length,2,
    `Stale callback started a request for channel_b with channel_a token: ${last.url.includes('channel_b.m3u8')&&last.url.includes('TEST_TOKEN_A')}`);
});
check('R9: stored explicit 720p choice must survive a different source label',()=>{
  const {c}=env();c.Play_qualities=c.Play_extractQualities('#EXTM3U\n'+rendition('1080p',1920,1080)+rendition('720p',1280,720));
  c.Play_quality='720p | source';c.Play_isOn=false;c.Play_qualityChanged();
  assert.equal(c.Play_qualities[c.Play_qualityIndex].resolution,'1280x720',`Stored 720p | source selects ${c.Play_quality}`);
});
check('R10: empty compatible VOD quality list must not throw',()=>{
  const {c}=env();c.PlayVod_qualities=[];
  assert.doesNotThrow(()=>c.PlayVod_qualityChanged());
});
check('R11: live HLS timeupdate must advance the application playback time',()=>{
  const {c}=env();c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();
  const video=c.Play_avplay_hls_player;video.paused=false;video.currentTime=60;video.dispatch('timeupdate');
  assert.ok(c.Play_currentTime>0,`video.currentTime=60 seconds, Play_currentTime=${c.Play_currentTime}`);
});
check('Control: fMP4 parser rejects a truncated box',()=>{
  const iso=require(path.join(root,'app/general/Fmp4TrackIsolation.js'));
  assert.throws(()=>iso.tracks(new Uint8Array([0,0,0,10,109,111,111,118])),/Invalid box size/);
  return 'Malformed input rejected';
});
check('Fatal manifest failure must enter terminal UI without an unusable restart',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();
  c.Play_StartupRetryUsed=true;
  c.hls.trigger(c.Hls.Events.ERROR,{fatal:true,type:c.Hls.ErrorTypes.NETWORK_ERROR,details:'manifestLoadError'});
  assert.equal(c.hls,null);assert.ok(stats.warning>0 && stats.terminal>0);
});
check('VOD replay consumes the replay flag and later quality changes preserve position',()=>{
  const {c}=env();c.PlayVod_isOn=true;c.PlayVod_useHls=true;c.PlayVod_replay=true;
  c.PlayVod_playingUrl='https://example.invalid/vod.m3u8';c.PlayVod_onPlayer();
  assert.equal(c.PlayVod_replay,false);
  c.Play_avplay_hls_player.currentTime=75;c.PlayVod_onPlayer();
  c.PlayVod_ProgresBarrUpdate=()=>{};c.PlayClip_HasVOD=false;
  c.Play_avplay_hls_player.dispatch('loadedmetadata');
  assert.equal(c.Play_avplay_hls_player.currentTime,75);
});
check('Media recovery is bounded and stopped controllers cannot affect playback',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();
  c.Play_HasStarted=true;
  const old=c.hls;
  for(let i=0;i<3;i++)old.trigger(c.Hls.Events.ERROR,{fatal:true,type:c.Hls.ErrorTypes.MEDIA_ERROR});
  assert.equal(stats.recover,2);assert.equal(c.hls,null);assert.ok(stats.terminal>0);
  const terminal=stats.terminal;
  old.trigger(c.Hls.Events.ERROR,{fatal:true,type:c.Hls.ErrorTypes.MEDIA_ERROR});
  assert.equal(stats.terminal,terminal);
});
check('Requests from a closed and reopened same channel are rejected',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_isLive=true;
  c.Play_Headers=[];c.Play_live_token='{"channel":"%x"}';c.Play_state=c.Play_STATE_LOADING_TOKEN;
  c.Play_loadDataRequest();const old=stats.requests[0];c.Play_InvalidateSession();c.Play_loadDataRequest();
  old.respond({});assert.equal(stats.requests.length,2);assert.ok(old.aborted);
});
check('A master without EXT-X-MEDIA or BANDWIDTH still keeps a valid rendition',()=>{
  const {c}=env();const q=c.Play_extractQualities('#EXTM3U\r\n#EXT-X-STREAM-INF:CODECS="avc1.4d401f,mp4a.40.2",RESOLUTION=1280x720,FRAME-RATE=60\r\nhttps://example.invalid/720.m3u8');
  assert.equal(q.length,1);assert.equal(q[0].id,'720p60 | source');
});
check('Reload gets a fresh token for the same channel and retains the playing quality',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_isLive=true;c.Play_LiveUseHls=true;
  c.Play_qualityPlaying='1080p60';c.Play_quality='720p';
  c.Main_values.Play_selectedChannel_id='123';c.Play_Headers=[];
  c.Play_live_token='{"channel":"%x"}';c.Play_state=c.Play_STATE_LOADING_TOKEN;
  c.Play_selectedChannel_id_Old='previous_channel';
  c.Play_loadDataRequest();const oldRequest=stats.requests[0];
  c.initHLSPlayer();const oldPlayer=c.hls;const oldVideo=c.Play_avplay_hls_player;
  c.Play_RetryLater(()=>{throw new Error('A stale retry ran');},100);
  const staleRetry=stats.timers[stats.timers.length-1];
  // Metadata, chat and UI boundaries; Play_Start and the token request remain real.
  for(const name of ['Main_empty','Main_SaveValues','UserLiveFeed_Hide',
    'UserLiveFeed_SetFeedPicText','ChatLive_Clear','Play_updateStreamInfoStart','Play_updateStreamInfo',
    'PlayClip_UpdateGameInfo','Play_IconsResetFocus','PlayClip_HideShowNext','Main_handleKeyUp'])c[name]=()=>{};
  c.IMG_404_LOGO_TEMP='';c.PlayClip_qualities=[];
  c.Play_StartupRetryUsed=true;c.Play_ReloadLive(true);
  assert.equal(c.Play_StartupRetryUsed,true);
  assert.ok(oldRequest.aborted);assert.equal(stats.destroy,1);assert.ok(oldVideo.playbackDisposed);
  assert.equal(c.Main_values.Play_selectedChannel,'channel_a');assert.equal(c.Main_values.Play_selectedChannel_id,'123');
  assert.equal(c.Play_quality,'1080p60');assert.equal(c.Play_qualityPlaying,'1080p60');
  assert.equal(c.Play_tokenResponse,0);assert.equal(c.Play_playlistResponse,0);
  assert.equal(c.Play_selectedChannel_id_Old,null);staleRetry();
  assert.equal(stats.requests.length,2);assert.equal(stats.requests[1].method,'POST');
  const count=stats.requests.length;
  oldRequest.respond(JSON.stringify({data:{streamPlaybackAccessToken:{value:'TEST_OLD',signature:'TEST_OLD'}}}));
  assert.equal(stats.requests.length,count);
  oldPlayer.trigger(c.Hls.Events.ERROR,{fatal:true,type:c.Hls.ErrorTypes.MEDIA_ERROR});
  assert.equal(stats.terminal,0);
  c.Play_PlayHLSUrl('https://example.invalid/fresh.m3u8');
  assert.notEqual(c.hls,oldPlayer);assert.equal(c.hls.url,'https://example.invalid/fresh.m3u8');
  c.Play_Playing=true;oldVideo.dispatch('pause');assert.equal(c.Play_Playing,true);
  c.Play_ReloadLive();assert.equal(c.Play_StartupRetryUsed,false);
});
check('Live controls focus Reload with Right and activate it with OK; Left returns to Play',()=>{
  const {c}=env();c.Play_isOn=true;c.PlayVod_PanelY=1;c.PlayClip_EnterPos=0;
  c.KEY_LEFT=37;c.KEY_RIGHT=39;c.KEY_ENTER=13;c.UserLiveFeed_isFeedShow=()=>false;
  c.Play_isPanelShown=()=>true;
  let reload=0,pause=0;c.Play_ReloadLive=()=>reload++;c.Play_KeyPause=()=>pause++;
  c.Play_handleKeyDown({keyCode:39});
  assert.ok(c.document.getElementById('reload_button').classList.contains('progress_bar_div_focus'));
  c.Play_handleKeyDown({keyCode:13});assert.equal(reload,1);assert.equal(pause,0);
  c.Play_handleKeyDown({keyCode:37});c.Play_handleKeyDown({keyCode:13});
  assert.equal(pause,1);assert.equal(reload,1);
  c.PlayVod_isOn=true;c.Play_ReloadFocused=true;c.PlayVod_IconsBottonFocus();
  assert.ok(!c.document.getElementById('reload_button').classList.contains('progress_bar_div_focus'));
  assert.ok(c.document.getElementById('pause_button').classList.contains('progress_bar_div_focus'));
});
check('The live error dialog offers Reload and skips the hidden VOD action',()=>{
  const {c}=env();c.Play_isOn=true;c.Play_EndSet(1);
  assert.equal(c.Play_Endcounter,0);assert.equal(c.document.getElementById('dialog_end_replay_text').textContent,'Reload');
  c.KEY_LEFT=37;c.KEY_RIGHT=39;c.KEY_ENTER=13;c.UserLiveFeed_isFeedShow=()=>false;
  c.Play_isEndDialogVisible=()=>true;c.Play_EndFocus=true;c.UserLiveFeed_Hide=()=>{};
  c.STR_IS_OFFLINE='';c.STR_BR='';c.STR_STREAM_END_EXIT='';
  c.Play_handleKeyDown({keyCode:39});assert.equal(c.Play_Endcounter,2);
  c.Play_handleKeyDown({keyCode:37});assert.equal(c.Play_Endcounter,0);
  let reload=0;c.Play_ReloadLive=()=>reload++;
  c.Play_handleKeyDown({keyCode:13});assert.equal(reload,1);
});
check('Live delay is approximate and hidden for Native, VOD, missing metadata and stopped video',()=>{
  const {c}=env();c.Play_isOn=true;c.Play_LiveUseHls=true;
  c.hls={latency:8.4,latestLevelDetails:{live:true}};
  c.Play_UpdateLiveDelay();assert.equal(c.document.getElementById('stream_live_delay').textContent,'LIVE · ~8 s');
  c.Play_LiveUseHls=false;c.Play_UpdateLiveDelay();assert.equal(c.document.getElementById('stream_live_delay').textContent,'');
  c.Play_LiveUseHls=true;c.PlayVod_isOn=true;assert.equal(c.Play_GetLiveDelay(),null);
  c.PlayVod_isOn=false;c.hls.latestLevelDetails=null;assert.equal(c.Play_GetLiveDelay(),null);
  c.hls.latestLevelDetails={live:true};c.Play_avplay_hls_player.playbackDisposed=true;assert.equal(c.Play_GetLiveDelay(),null);
});
check('Debug is off by default, updates when enabled, redacts URLs/tokens and stops on disable',()=>{
  const {c,stats}=env();vm.runInContext(read('app/general/PlaybackDiagnostics.js'),c);
  c.PlaybackDiagnostics('disabled error');assert.equal(stats.logs.length,0);assert.equal(stats.intervals.size,0);
  c.Play_isOn=true;c.Play_LiveUseHls=true;c.Play_avplay_hls_player.currentTime=5;
  c.PlaybackDiagnostics.setEnabled(true);assert.equal(stats.intervals.size,1);
  c.PlaybackDiagnostics('failure https://example.invalid/test?token=TEST_SECRET token=TEST_SECRET');
  const overlay=c.document.getElementById('playback_debug');
  assert.ok(overlay.textContent.includes('[URL]'));assert.ok(!overlay.textContent.includes('TEST_SECRET'));
  assert.ok(overlay.textContent.includes('time=5.0'));
  c.Play_avplay_hls_player.currentTime=12;for(const tick of stats.intervals.values())tick();
  assert.ok(overlay.textContent.includes('time=12.0'));
  c.PlaybackDiagnostics.setEnabled(false);assert.equal(overlay.style.display,'none');assert.equal(stats.intervals.size,0);
});
check('Auto selects HLS for fMP4 before preparing Native and selects Native for TS',()=>{
  for(const fmp4 of [true,false]) {
    const {c,stats}=env();c.Play_isOn=true;c.Play_PlayerMode=c.Play_PLAYER_AUTO;
    c.Play_playingUrl='https://example.invalid/live.m3u8';
    c.Play_onPlayer();assert.equal(stats.prepare,0);assert.equal(stats.requests.length,1);
    stats.requests[0].respond('#EXTM3U\r\n'+(fmp4?'#EXT-X-MAP:URI="init.mp4"\r\n':'')+'#EXTINF:2,\r\nsegment.'+(fmp4?'mp4':'ts'));
    assert.equal(c.Play_LiveUseHls,fmp4);assert.equal(stats.prepare,fmp4?0:1);
    assert.equal(c.document.getElementById('stream_player_mode').textContent,fmp4?'Auto · HLS':'Auto · Native');
    if(fmp4) {assert.ok(stats.videoPlay>0);assert.equal(c.hls.url,c.Play_playingUrl);}
  }
});
check('Auto recovers from an IDLE Native prepare timeout and ignores a late success callback',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_PlayerMode=c.Play_PLAYER_AUTO;
  c.Play_LiveUseHls=false;c.Play_playingUrl='https://example.invalid/live.m3u8';
  c.Play_avplay.getState=()=> 'IDLE';c.Play_PlayNativeLive(c.Play_playingUrl);
  assert.equal(stats.timerDelays[0],15000);
  const lateSuccess=stats.pendingReady[0];stats.timers[0]();
  assert.equal(c.Play_LiveUseHls,true);assert.ok(stats.videoPlay>0);
  lateSuccess();assert.equal(stats.nativePlay,0);
});
check('Forced Native reports unsupported format without silently changing backend',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_PlayerMode=c.Play_PLAYER_NATIVE;c.Play_LiveUseHls=false;
  c.Play_StartupRetryUsed=true;
  c.Play_playingUrl='https://example.invalid/live.m3u8';
  c.Play_PlayNativeLive(c.Play_playingUrl);
  c.Play_listener.onerror('PLAYER_ERROR_NOT_SUPPORTED_FORMAT');
  assert.equal(c.Play_LiveUseHls,false);assert.equal(c.hls,null);assert.equal(stats.terminal,1);assert.equal(stats.warning,1);
  stats.pendingReady[0]();stats.timers[0]();assert.equal(stats.nativePlay,0);assert.equal(stats.terminal,1);
});
check('Obsolete Auto playlist requests cannot restart an earlier quality or closed channel',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_PlayerMode=c.Play_PLAYER_AUTO;
  c.Play_playingUrl='https://example.invalid/720.m3u8';c.Play_AutoSelectPlayer(c.Play_playingUrl);
  const old=stats.requests[0];c.Play_playingUrl='https://example.invalid/1080.m3u8';c.Play_AutoSelectPlayer(c.Play_playingUrl);
  assert.ok(old.aborted);old.respond('#EXTM3U\n#EXTINF:2,\nsegment.ts');assert.equal(stats.prepare,0);
  c.Play_InvalidateSession();stats.requests[1].respond('#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:2,\nsegment.mp4');
  assert.equal(stats.videoPlay,0);assert.equal(stats.prepare,0);
});
check('Auto can use HLS when playlist detection fails; HLS mode does not need a preflight request',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_PlayerMode=c.Play_PLAYER_AUTO;
  c.Play_playingUrl='https://example.invalid/live.m3u8';c.Play_onPlayer();stats.requests[0].ontimeout();
  assert.equal(c.Play_LiveUseHls,true);assert.ok(stats.videoPlay>0);
  c.Play_PlayerMode=c.Play_PLAYER_HLS;c.Play_LiveUseHls=true;const requests=stats.requests.length;
  c.Play_onPlayer();assert.equal(stats.requests.length,requests);
});
check('Player initialization keeps Auto on a clean install and preserves saved modes and accounts',()=>{
  for(const [saved,expected] of [[null,1],['2',1],['1',0],['3',2]]) {
    const {c}=env(),noop=()=>{};
    const stored=new Map([['AddUser_UsernameArray','TEST_ACCOUNT_STATE'],['ttv_lolProxy','2'],['purple_adblock','2']]);
    if(saved!==null)stored.set('player_mode',saved);
    c.localStorage={getItem:key=>stored.get(key)||null,setItem:(key,value)=>stored.set(key,value)};
    vm.runInContext(read('app/specific/Settings.js'),c);
    const main=read('app/specific/Main.js');
    for(const name of ['Main_getItemInt','Main_getItemBool']) {
      vm.runInContext(main.match(new RegExp('function '+name+'\\([^]*?\\n\\}'))[0],c);
    }
    for(const name of ['Settings_SetBuffers','Settings_SetClock','Main_SetThumb','Settings_SetAnimations',
      'Settings_ShowCounter','Settings_set_http','Play_ChatSize','Play_ChatBackgroundChange','Play_SetChatFont'])c[name]=noop;
    c.PlaybackDiagnostics.setEnabled=noop;c.Main_getElementById=id=>c.document.getElementById(id);
    c.tizen={systeminfo:{getCapability:()=> '2.4.0'}};c.webapis.avplay=c.Play_avplay;c.webapis.preview={setPreviewData:noop};
    c.IMG_404_LOGO='';c.AddCode_clientId='example-client';c.AddCode_client_backup='example-client';
    c.Main_AcceptHeader='Accept';c.Main_TwitchV5Json='application/json';c.Main_Authorization='Authorization';
    c.Settings_SetDefautls();c.Play_PreStart();
    assert.equal(c.Play_PlayerMode,expected,'Player mode after full initialization, saved='+saved);
    assert.equal(c.Settings_Obj_default('player_mode'),expected);
    assert.equal(stored.get('AddUser_UsernameArray'),'TEST_ACCOUNT_STATE');
    assert.equal(Object.hasOwn(c.Settings_value,'ttv_lolProxy'),false);
    assert.equal(Object.hasOwn(c.Settings_value,'purple_adblock'),false);
    c.Play_isOn=true;c.Play_state=c.Play_STATE_LOADING_TOKEN;c.Play_Headers=[];c.Play_live_token='{"channel":"%x"}';
    c.Play_loadDataRequest();assert.equal(c.Play_requests.at(-1).url,'https://gql.twitch.tv/gql');
  }
});
check('Five timestamped errors stay in memory, include sanitized exception text and reset after restart',()=>{
  const {c,stats}=env();const stored=new Map([['playback_error_history','OLD_HISTORY'],['account','TEST_ACCOUNT_STATE']]);
  c.localStorage={getItem:key=>stored.get(key)||null,setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)};
  vm.runInContext(read('app/general/PlaybackDiagnostics.js'),c);
  for(let i=0;i<7;i++)c.PlaybackDiagnostics.error('HLS','error_'+i,new Error('Cannot append fragment '+i));
  assert.equal(stored.has('playback_error_history'),false);assert.equal(stored.get('account'),'TEST_ACCOUNT_STATE');
  assert.equal(stats.logs.length,0);assert.equal(stats.intervals.size,0);
  c.Play_isOn=true;c.PlaybackDiagnostics.setEnabled(true);
  const current=c.document.getElementById('playback_debug');
  assert.match(current.textContent,/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} \| HLS \| error_2/);
  assert.equal((current.textContent.match(/\| HLS \| error_/g)||[]).length,5);
  assert.ok(current.textContent.includes('Error: Cannot append fragment 6'));
  c.PlaybackDiagnostics.setEnabled(false);
  c.PlaybackDiagnostics.error('HLS','internalException',new Error('Failure https://example.invalid/?token=URL_SECRET token=TEST_SECRET Authorization: Bearer BEARER_SECRET'));
  c.PlaybackDiagnostics.setEnabled(true);
  assert.ok(current.textContent.includes('internalException'));assert.ok(current.textContent.includes('[URL]'));
  assert.ok(!/URL_SECRET|TEST_SECRET|BEARER_SECRET/.test(current.textContent));
  const next=env().c;next.localStorage=c.localStorage;
  next.tizen={application:{getAppInfo:()=>({version:'4.0.8'})},systeminfo:{getCapability:()=> 'TEST_TIZEN'}};
  next.webapis.productinfo={getModel:()=> 'TEST_TV_MODEL'};
  vm.runInContext(read('app/general/PlaybackDiagnostics.js'),next);
  next.Play_isOn=true;next.PlaybackDiagnostics.setEnabled(true);
  const overlay=next.document.getElementById('playback_debug');
  assert.ok(overlay.textContent.includes('APP: 4.0.8 | TV: TEST_TV_MODEL | Tizen: TEST_TIZEN'));
  assert.ok(!overlay.textContent.includes('Last errors'));
});
check('Native startup uses the timeout selected in settings',()=>{
  const {c,stats}=env();vm.runInContext(read('app/specific/Settings.js'),c);
  c.Settings_value.native_prepare_timeout.defaultValue=3;
  c.Settings_SetDefault('native_prepare_timeout');
  c.Play_isOn=true;c.Play_PlayerMode=c.Play_PLAYER_AUTO;c.Play_LiveUseHls=false;
  c.Play_PlayNativeLive('https://example.invalid/live.m3u8');
  assert.equal(stats.timerDelays[0],30000);
});
check('HLS internal exceptions pass their message to the diagnostic history',()=>{
  const {c}=env();const errors=[];c.PlaybackDiagnostics.error=(...args)=>errors.push(args);
  c.Play_isOn=true;c.Play_LiveUseHls=true;c.Play_PlayHLSUrl('https://example.invalid/live.m3u8');
  const error=new Error('Failed to parse fragment');
  c.hls.trigger(realHls.Events.ERROR,{type:realHls.ErrorTypes.OTHER_ERROR,details:'internalException',fatal:false,error});
  assert.equal(errors[0][0],'HLS');assert.equal(errors[0][1],'internalException');assert.equal(errors[0][2],error);
});
check('A fatal startup error reloads once, retains diagnostics and ignores obsolete callbacks',()=>{
  const {c,stats}=env();vm.runInContext(read('app/general/PlaybackDiagnostics.js'),c);
  c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();const old=c.hls;
  let reload=0;c.Play_ReloadLive=automatic=>{assert.equal(automatic,true);reload++;};
  const error={fatal:true,type:c.Hls.ErrorTypes.OTHER_ERROR,details:'internalException',error:new Error('Startup fixture exception')};
  old.trigger(c.Hls.Events.ERROR,error);
  assert.equal(c.Play_StartupRetryUsed,true);assert.equal(stats.warning,0);assert.equal(stats.terminal,0);
  const retry=stats.timers.at(-1);old.trigger(c.Hls.Events.ERROR,error);retry();assert.equal(reload,1);
  c.initHLSPlayer();c.hls.trigger(c.Hls.Events.ERROR,error);
  assert.equal(stats.terminal,1);assert.equal(stats.warning,1);
  c.PlaybackDiagnostics.setEnabled(true);
  assert.ok(c.document.getElementById('playback_debug').textContent.includes('Startup fixture exception'));
  const stopped=env();stopped.c.Play_isOn=true;stopped.c.Play_LiveUseHls=true;stopped.c.initHLSPlayer();
  stopped.c.hls.trigger(stopped.c.Hls.Events.ERROR,error);const late=stopped.stats.timers.at(-1);
  stopped.c.Play_InvalidateSession();stopped.c.Play_ReloadLive=()=>{throw new Error('Restarted a closed channel');};late();
});
check('Successful playback prevents automatic Reload on a later fatal error',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();
  c.Play_avplay_hls_player.dispatch('playing');
  c.hls.trigger(c.Hls.Events.ERROR,{fatal:true,type:c.Hls.ErrorTypes.OTHER_ERROR,details:'internalException'});
  assert.equal(c.Play_HasStarted,true);assert.equal(c.Play_StartupRetryUsed,false);assert.equal(stats.terminal,1);
});
check('HLS live pause stops loading and Play resumes from the same buffered position',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();
  const video=c.Play_avplay_hls_player;video.currentTime=25;video.paused=false;
  c.Play_KeyPause(1);assert.equal(video.paused,true);assert.equal(stats.stopLoad,1);assert.equal(video.currentTime,25);
  c.Play_KeyPause(1);assert.equal(video.paused,false);assert.equal(c.hls.startPosition,25);
  c.PlayVod_isOn=true;c.PlayVod_useHls=true;const stops=stats.stopLoad;c.Play_KeyPause(2);assert.equal(stats.stopLoad,stops);
});
check('To live seeks after a fresh playlist update and is unavailable for Native or VOD',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();
  const player=c.hls,video=c.Play_avplay_hls_player;player.latestLevelDetails={live:true};player.liveSyncPosition=90;
  video.currentTime=25;video.paused=true;c.Play_UpdateGoLiveButton();
  assert.equal(c.document.getElementById('to_live_button').style.display,'inline-block');
  c.Play_GoLive();assert.equal(c.Play_GoLivePending,true);assert.equal(video.currentTime,25);
  player.liveSyncPosition=110;player.trigger(c.Hls.Events.LEVEL_UPDATED,{});
  assert.equal(video.currentTime,110);assert.equal(video.paused,false);assert.equal(c.Play_GoLivePending,false);assert.equal(stats.destroy,0);
  c.Play_LiveUseHls=false;c.Play_UpdateGoLiveButton();assert.equal(c.document.getElementById('to_live_button').style.display,'none');
  c.Play_GoLive();assert.equal(c.Play_GoLivePending,false);
  c.Play_LiveUseHls=true;c.PlayVod_isOn=true;c.Play_UpdateGoLiveButton();assert.equal(c.Play_CanGoLive(),false);
  c.PlayVod_isOn=false;c.Play_GoLive();c.Play_InvalidateSession();player.liveSyncPosition=150;
  player.trigger(c.Hls.Events.LEVEL_UPDATED,{});assert.equal(video.currentTime,110);
});
check('Live controls navigate Play, Reload and To live while Native skips To live',()=>{
  const {c}=env();c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();c.hls.latestLevelDetails={live:true};
  c.PlayVod_PanelY=1;c.PlayClip_EnterPos=0;c.KEY_LEFT=37;c.KEY_RIGHT=39;c.KEY_ENTER=13;
  c.UserLiveFeed_isFeedShow=()=>false;c.Play_isPanelShown=()=>true;let seek=0;c.Play_GoLive=()=>seek++;
  c.Play_handleKeyDown({keyCode:39});assert.equal(c.Play_ReloadFocused,true);
  c.Play_handleKeyDown({keyCode:39});assert.equal(c.Play_ToLiveFocused,true);
  assert.ok(c.document.getElementById('to_live_button').classList.contains('progress_bar_div_focus'));
  c.Play_handleKeyDown({keyCode:13});assert.equal(seek,1);
  c.Play_handleKeyDown({keyCode:37});assert.equal(c.Play_ToLiveFocused,false);assert.equal(c.Play_ReloadFocused,true);
  c.Play_handleKeyDown({keyCode:37});assert.equal(c.Play_ReloadFocused,false);
  c.Play_LiveUseHls=false;c.Play_handleKeyDown({keyCode:39});c.Play_handleKeyDown({keyCode:39});assert.equal(c.Play_ToLiveFocused,false);
});
check('Clip playback reactivates error handling after a previous player was stopped',()=>{
  const {c,stats}=env();vm.runInContext(read('app/specific/PlayClip.js'),c);
  c.Play_EndSet=()=>{};
  c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();c.Play_offPlayer();
  c.Play_isOn=false;c.PlayClip_isOn=true;c.PlayClip_playingUrl='https://example.invalid/clip.mp4';
  const errors=[];c.PlaybackDiagnostics.error=(...args)=>errors.push(args);
  c.PlayClip_onPlayer();const plays=stats.videoPlay,video=c.Play_avplay_hls_player;
  video.error={code:2};video.dispatch('error');
  assert.equal(errors.length,1);assert.equal(c.Play_onPlayerCounter,1);assert.equal(stats.videoPlay,plays+1);
  video.dispatch('error');video.dispatch('error');assert.equal(stats.terminal,1);
});
check('Clip requests stop on close and obsolete replies cannot replace a reopened clip or live stream',()=>{
  const response=JSON.stringify({data:{clip:{playbackAccessToken:{signature:'example-signature',value:'example-token'},
    videoQualities:[{quality:'720',frameRate:30,sourceURL:'https://example.invalid/clip.mp4'}]}}});
  for(const television of [true,false]) {
    const {c,stats}=env();vm.runInContext(read('app/specific/PlayClip.js'),c);
    const noop=()=>{};
    for(const name of ['Chat_NoVod','PlayClip_loadVodOffsett','PlayVod_jumpSteps','Main_replaceClassEmoji',
      'PlayClip_SetOpenVod','Play_IconsResetFocus','PlayClip_UpdateNext','Play_EndSet','Play_hideFollow',
      'Main_handleKeyUp','Play_UpdateVideoStatus','PlayClip_hidePanel','Chat_Clear','Play_ClearPlayer','UserLiveFeed_Hide'])c[name]=noop;
    c.AddUser_UserIsSet=()=>false;c.Main_values.ChannelVod_vodId=null;
    c.Main_clientIdHeader='Client-ID';c.Main_Headers_Backup=[['Client-ID','example-client']];
    c.ChannelClip_playUrl='example-clip';c.ChannelClip_title='Example';c.ChannelClip_createdAt='';c.ChannelClip_views=1;
    c.Play_controls[c.Play_controlsOpenVod]={setLable:noop};c.Play_controls[c.Play_controlsChanelCont]={setLable:noop};
    c.Main_IsNotBrowser=television;
    c.PlayClip_Start();const first=stats.requests.at(-1);
    first.respond(response);assert.equal(stats.videoPlay,television?1:0);assert.equal(c.Play_requests.length,0);
    c.PlayClip_PreshutdownStream();c.PlayClip_Start();const pending=stats.requests.at(-1);
    // Abort can synchronously dispatch readyState 4 with status 0.
    pending.abort=function(){this.aborted=true;this.respond('',0);};
    c.PlayClip_PreshutdownStream();
    const plays=stats.videoPlay,requests=stats.requests.length;
    pending.respond(response);pending.respond('',500);
    assert.equal(stats.videoPlay,plays);assert.equal(stats.requests.length,requests);
    assert.equal(pending.aborted,true);assert.equal(c.PlayClip_isOn,false);assert.equal(c.Play_requests.length,0);
    c.PlayClip_Start();const current=stats.requests.at(-1);
    pending.respond(response);assert.equal(stats.videoPlay,plays);assert.ok(c.Play_requests.includes(current));
    current.respond(response);assert.equal(stats.videoPlay,plays+(television?1:0));assert.equal(c.Play_requests.length,0);
    if (television) {
      const video=c.Play_avplay_hls_player,beforeError=stats.videoPlay;
      video.error={code:2};video.dispatch('error');
      assert.equal(video.listeners.error.length,1);
      assert.equal(stats.videoPlay,beforeError+1);
      assert.equal(c.Play_onPlayerCounter,1);
      assert.equal(stats.terminal,0);
    }
    c.PlayClip_PreshutdownStream();c.Play_isOn=true;c.Play_LiveUseHls=true;c.initHLSPlayer();
    const live=c.hls,destroyed=stats.destroy,livePlays=stats.videoPlay;
    current.respond(response);assert.equal(c.hls,live);assert.equal(stats.destroy,destroyed);assert.equal(stats.videoPlay,livePlays);
  }
});
check('A failed logo request retries the request and accepts its successful response',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Main_helix_api='https://example.invalid/';
  const requests=[];c.BasexmlHttpGet=(...args)=>requests.push(args);c.Play_partnerIcon=()=>{};c.IMG_404_LOGO='';
  c.Play_updateStreamLogo();requests[0][5]();stats.timers.at(-1)();assert.equal(requests.length,2);
  requests[1][4](JSON.stringify({data:[{broadcaster_type:'',profile_image_url:'https://example.invalid/logo.png'}]}));
  assert.equal(c.Play_LoadLogoSucess,true);
  assert.equal(c.document.getElementById('stream_info_icon').src,'https://example.invalid/logo.png');
});
check('Clip VOD lookup and metadata replies cannot affect another playback session',()=>{
  const {c,stats}=env();vm.runInContext(read('app/specific/PlayClip.js'),c);
  for(const name of ['Chat_Clear','Play_ClearPlayer','UserLiveFeed_Hide','Play_IconsResetFocus','PlayClip_hidePanel'])c[name]=()=>{};
  const starts=[];let chat=0,warnings=0;
  c.Main_ready=fn=>starts.push({fn:fn.name,vod:c.Main_values.ChannelVod_vodId,offset:c.Main_values.vodOffset});
  c.Chat_Init=()=>chat++;c.Chat_NoVod=()=>warnings++;c.PlayClip_OpenVodEndError=()=>warnings++;
  c.Main_clientIdHeader='Client-ID';c.Main_Headers_Backup=[['Client-ID','example-client']];
  c.PlayClip_HasVOD=true;c.PlayClip_isOn=true;c.ChannelClip_playUrl='clip-a';
  c.ChannelVod_vodOffset=-1;c.Main_values.ChannelVod_vodId='vod-a';
  c.PlayClip_OpenVod();const lookup=stats.requests.at(-1);
  c.PlayClip_loadVodOffsett();const metadata=stats.requests.at(-1);
  for(const req of [lookup,metadata])req.abort=function(){this.aborted=true;this.respond('',0);};
  c.PlayClip_PreshutdownStream();assert.ok(lookup.aborted&&metadata.aborted);
  c.Play_InvalidateSession();c.PlayClip_isOn=true;c.ChannelClip_playUrl='clip-b';
  c.Main_values.ChannelVod_vodId='vod-b';c.ChannelVod_vodOffset=-1;
  const response=JSON.stringify({data:{clip:{videoOffsetSeconds:123}}});
  lookup.respond(response);metadata.respond(response);lookup.respond('',500);metadata.respond('',500);
  assert.equal(starts.length,0);assert.equal(chat,0);assert.equal(warnings,0);
  assert.equal(c.PlayClip_isOn,true);assert.equal(c.ChannelVod_vodOffset,-1);assert.equal(c.Play_requests.length,0);
  c.PlayClip_loadVodOffsett();stats.requests.at(-1).respond(JSON.stringify({data:{clip:{videoOffsetSeconds:0}}}));
  assert.equal(chat,1);assert.equal(c.ChannelVod_vodOffset,0);assert.equal(c.Play_requests.length,0);
  c.ChannelVod_vodOffset=-1;c.PlayClip_OpenVod();stats.requests.at(-1).respond(JSON.stringify({data:{clip:{videoOffsetSeconds:0}}}));
  assert.deepEqual(starts,[{fn:'PlayVod_Start',vod:'vod-b',offset:0}]);assert.equal(c.Play_requests.length,0);
});
check('Tizen 2.4 keeps the original HLS config in both latency modes; Tizen 3 enables conversion',()=>{
  const {c}=env();
  for(const version of ['2.4.0',2.4,undefined,'unknown','3.0',3]) {
    c.Play_TizenVersion=version;
    for(const lowLatency of [false,true]) {
      c.Play_LowLatency=lowLatency;
      const config=c.Play_GetHlsConfig();
      const enabled=parseFloat(version)>=3;
      assert.equal(Object.hasOwn(config,'fLoader'),enabled);
      if(enabled) { assert.equal(config.fLoader,c.Fmp4ToTsLoader);delete config.fLoader; }
      assert.deepEqual(JSON.parse(JSON.stringify(config)),{
        enableWorker:false,lowLatencyMode:lowLatency,
        liveSyncDurationCount:lowLatency?2:3,liveMaxLatencyDurationCount:lowLatency?4:6
      });
    }
  }
});
check('Fragment loader converts media, preserves init/parts/TS/failures and forwards loader callbacks',()=>{
  const {c}=env();let conversions=0,aborted=0,destroyed=0;
  const stats={loaded:4};const network={fixture:true};
  const original=new Uint8Array([1,2,3,4]).buffer;
  const ts=new Uint8Array([0x47,0,0,0]);
  let throwConversion=false;
  c.PlayHlsRemux_GetInit=()=>({tracks:{}});
  c.PlayHlsRemux_FragmentToTs=()=>{conversions++;if(throwConversion)throw Error('Fixture conversion error');return ts;};
  c.Hls.DefaultConfig={loader:class {
    constructor() { this.stats=stats; }
    load(context,config,callbacks) {
      callbacks.onProgress(stats,context,original,network);
      callbacks.onSuccess({data:original},stats,context,network);
    }
    abort() { aborted++; }
    destroy() { destroyed++; }
    getCacheAge() { return 5; }
    getResponseHeader(name) { return name==='Content-Type'?'video/mp4':null; }
  }};
  const loader=new c.Fmp4ToTsLoader({});assert.equal(loader.stats,stats);
  const media={frag:{sn:1,initSegment:{data:new Uint8Array([0])}}};
  const init={frag:{sn:'initSegment'}};
  const part={frag:media.frag,part:{index:0}};
  const plainTs={frag:{sn:2}};
  for(const context of [media,init,part,plainTs]) {
    let response,progress=0;
    loader.load(context,{}, {
      onProgress(s,ctx,data,net) { assert.equal(s,stats);assert.equal(ctx,context);assert.equal(data,original);assert.equal(net,network);progress++; },
      onSuccess(r,s,ctx,net) { response=r;assert.equal(s,stats);assert.equal(ctx,context);assert.equal(net,network); }
    });
    assert.equal(response.data,context===media?ts.buffer:original);assert.equal(progress,1);
    assert.equal(loader.context,context);
  }
  assert.equal(conversions,1);
  throwConversion=true;
  loader.load(media,{}, {onProgress(){},onSuccess(r){assert.equal(r.data,original);}});
  assert.equal(loader.getCacheAge(),5);assert.equal(loader.getResponseHeader('Content-Type'),'video/mp4');
  loader.abort();loader.destroy();assert.equal(aborted,1);assert.equal(destroyed,1);
});
function loginEnv() {
  const state=env(),c=state.c,noop=()=>{};
  for(const file of ['app/specific/AddUser.js','app/specific/AddCode.js','app/specific/AddCodeDevice.js',
    'app/languages/en_US.js','app/languages/default.js'])vm.runInContext(read(file),c,{filename:file});
  c.en_USLang();c.DefaultLang();
  c.AddCode_clientId='example-client';c.AddCode_client_token='example-secret';c.AddCode_redirect_uri='https://example.invalid/login';
  c.Main_Bearer='Bearer ';c.Main_Bearer_User_Headers=[['Client-ID',c.AddCode_clientId],['Authorization',null]];
  c.Main_Bearer_Headers=[['Client-ID',c.AddCode_clientId],['Authorization','Bearer example-app-access']];
  c.Main_values.Users_AddcodePosition=0;c.Main_Users=6;
  c.AddUser_UsernameArray=[{name:'example_user',display_name:'Example',access_token:'example-old-access',refresh_token:'example-old-refresh',expires_in:3600}];
  c.Main_getElementById=id=>c.document.getElementById(id);
  const input=c.document.getElementById('oauth_input');
  Object.assign(input,{value:'',focus:noop,blur:noop,cloneNode:()=>input,parentNode:{replaceChild:noop}});c.Main_AddCodeInput=input;
  for(const name of ['Main_CounterDialogRst','ScreensObj_SetTopLable','Main_HideWarningDialog','Main_HideLoadDialog',
    'Main_SaveValues','Main_SwitchScreen','Main_showLoadDialog','Users_init','ChannelContent_setFollow'])c[name]=noop;
  c.Main_showWarningDialog=()=>state.stats.warning++;
  c.Main_isControlsDialogShown=c.Main_isAboutDialogShown=()=>false;
  Object.assign(c,{KEY_RETURN:10009,KEY_LEFT:37,KEY_RIGHT:39,KEY_ENTER:13});
  const stored=new Map([['AddUser_UsernameArray',JSON.stringify(c.AddUser_UsernameArray)]]);
  c.Main_setItem=(key,value)=>stored.set(key,value);state.stored=stored;
  state.begin=()=>{
    c.AddCode_init();c.AddCode_handleKeyDown({keyCode:13});
    state.stats.requests.at(-1).respond(JSON.stringify({device_code:'example-device-code',user_code:'EXAMPLECODE',
      expires_in:60,interval:5,verification_uri:'https://www.twitch.tv/activate?device-code=EXAMPLECODE'}));
  };
  return state;
}
check('Add user offers methods before the keyboard and opens the selected sign-in without another dialog',()=>{
  for(const method of ['device','legacy']) {
    const {c,stats}=loginEnv();let keyboard=0,switches=0;
    const input=c.document.getElementById('user_input');
    Object.assign(input,{value:'',focus:()=>keyboard++,blur:()=>{},cloneNode:()=>input,parentNode:{replaceChild:()=>{}}});
    c.Main_AddUserInput=input;c.Main_addUser=17;c.Main_Live=1;
    Object.assign(c,{KEY_RETURN_Q:81,KEY_KEYBOARD_DELETE_ALL:65376,KEY_KEYBOARD_DONE:65377,KEY_KEYBOARD_CANCEL:65378,KEY_KEYBOARD_BACKSPACE:8,KEY_KEYBOARD_SPACE:32});
    c.Main_SwitchScreenAction=()=>switches++;
    c.AddUser_init();
    assert.equal(c.AddCode_LoginMethod,'choice');assert.equal(keyboard,0);assert.equal(stats.requests.length,0);
    c.AddCode_handleKeyDown({keyCode:method==='device'?37:39});
    c.AddCode_handleKeyDown({keyCode:13});
    assert.equal(keyboard,1);assert.equal(c.AddUser_LoginMethod,method);
    c.AddUser_KeyboardEvent({keyCode:c.KEY_RETURN});
    assert.equal(c.AddCode_LoginMethod,'choice');assert.equal(c.AddUser_LoginMethod,null);
    c.AddCode_handleKeyDown({keyCode:method==='device'?37:39});c.AddCode_handleKeyDown({keyCode:13});
    c.AddUser_SaveNewUser(JSON.stringify({data:[{login:'example_second',id:'2',display_name:'Second',profile_image_url:''}]}));
    assert.equal(c.AddCode_LoginMethod,method);assert.equal(c.Main_values.Users_AddcodePosition,1);
    assert.equal(c.Users_ShowAutetication,false);assert.equal(switches,0);
    assert.equal(c.AddUser_UsernameArray[0].access_token,'example-old-access');
    if(method==='device')assert.equal(stats.requests.at(-1).url,'https://id.twitch.tv/oauth2/device');
    else assert.equal(stats.requests.length,0);
  }
});
check('Sign-in offers both methods and the legacy route retains its original code exchange',()=>{
  const {c,stats,stored}=loginEnv();const before=stored.get('AddUser_UsernameArray');c.AddCode_init();
  assert.equal(stats.requests.length,0);assert.equal(c.AddCode_LoginMethod,'choice');
  c.AddCode_handleKeyDown({keyCode:40});c.AddCode_handleKeyDown({keyCode:13});assert.equal(c.AddCode_LoginMethod,'legacy');
  c.AddCode_Code='example-authorization-code';c.AddCode_requestTokens();
  assert.equal(stats.requests[0].method,'POST');
  assert.ok(stats.requests[0].url.includes('grant_type=authorization_code'));
  assert.ok(stats.requests[0].url.includes(c.AddCode_redirect_uri));
  assert.equal(stored.get('AddUser_UsernameArray'),before);c.AddCode_exit();
});
check('Device login verifies the account before saving and uses the existing refresh mechanism',()=>{
  const {c,stats,stored,begin}=loginEnv();const before=stored.get('AddUser_UsernameArray');begin();
  assert.equal(stats.requests[0].url,'https://id.twitch.tv/oauth2/device');
  assert.equal(c.document.getElementById('oauth_device_code').textContent,'EXAMPLECODE');
  c.AddCode_DevicePoll();assert.ok(stats.requests[1].body.includes(encodeURIComponent('urn:ietf:params:oauth:grant-type:device_code')));
  stats.requests[1].respond(JSON.stringify({access_token:'example-new-access',refresh_token:'example-new-refresh',expires_in:3600}));
  assert.equal(stored.get('AddUser_UsernameArray'),before);
  assert.equal(stats.requests[2].url,'https://id.twitch.tv/oauth2/validate');
  stats.requests[2].respond(JSON.stringify({login:'example_user',client_id:c.AddCode_clientId,scopes:Array.from(c.AddCode_Scopes)}));
  assert.equal(c.AddUser_UsernameArray[0].access_token,'example-new-access');
  assert.equal(JSON.parse(stored.get('AddUser_UsernameArray'))[0].refresh_token,'example-new-refresh');
  assert.equal(c.AddCode_Device,null);assert.equal(c.Main_values.Main_Go,c.Main_Users);
  c.AddCode_refreshTokens(0,0,null,null);const refresh=stats.requests.at(-1);
  assert.ok(refresh.url.includes('grant_type=refresh_token'));assert.ok(refresh.url.includes('example-new-refresh'));
  refresh.respond(JSON.stringify({access_token:'example-renewed-access',refresh_token:'example-renewed-refresh',expires_in:3600,scope:Array.from(c.AddCode_Scopes)}));
  assert.equal(JSON.parse(stored.get('AddUser_UsernameArray'))[0].refresh_token,'example-renewed-refresh');
});
check('Device login cancellation ignores late token and validation replies without changing saved accounts',()=>{
  const {c,stats,stored,begin}=loginEnv();const before=stored.get('AddUser_UsernameArray');begin();
  c.AddCode_DevicePoll();const old=stats.requests.at(-1);c.AddCode_handleKeyDown({keyCode:c.KEY_RETURN});
  assert.ok(old.aborted);old.respond(JSON.stringify({access_token:'example-late-access',refresh_token:'example-late-refresh',expires_in:3600}));
  assert.equal(c.AddCode_LoginMethod,'choice');assert.equal(stats.requests.length,2);assert.equal(stored.get('AddUser_UsernameArray'),before);
  begin();c.AddCode_DevicePoll();stats.requests.at(-1).respond(JSON.stringify({access_token:'example-access',refresh_token:'example-refresh',expires_in:3600}));
  const validation=stats.requests.at(-1);c.AddCode_exit();
  validation.respond(JSON.stringify({login:'example_user',client_id:c.AddCode_clientId,scopes:Array.from(c.AddCode_Scopes)}));
  assert.equal(stored.get('AddUser_UsernameArray'),before);
});
check('Leaving the legacy method prevents its late replies and delayed UI callbacks from interrupting device login',()=>{
  const {c,stats,begin}=loginEnv();c.Main_Authorization='Authorization';
  c.AddCode_init();c.AddCode_handleKeyDown({keyCode:40});c.AddCode_handleKeyDown({keyCode:13});
  c.AddCode_Code='example-old-code';c.AddCode_requestTokens();const legacy=stats.requests.at(-1);
  c.AddCode_exit();begin();const before=c.AddUser_UsernameArray[0].access_token,requests=stats.requests.length;
  legacy.respond(JSON.stringify({access_token:'example-stale-access',refresh_token:'example-stale-refresh',expires_in:3600}));
  assert.equal(c.AddUser_UsernameArray[0].access_token,before);assert.equal(stats.requests.length,requests);
  c.AddCode_ShowMethods();c.AddCode_handleKeyDown({keyCode:40});c.AddCode_handleKeyDown({keyCode:13});
  c.AddCode_requestTokensFail();const delayed=stats.timers.at(-1);c.AddCode_exit();begin();
  let keyboard=0;c.Main_AddCodeInput.focus=()=>keyboard++;delayed();
  assert.equal(keyboard,0);assert.equal(c.AddCode_LoginMethod,'device');
});
check('Device login handles pending, slowdown, network timeout and code expiry with a retry option',()=>{
  const {c,stats,stored,begin}=loginEnv();const before=stored.get('AddUser_UsernameArray');begin();
  c.AddCode_DevicePoll();stats.requests.at(-1).respond(JSON.stringify({message:'authorization_pending'}),400);
  assert.equal(stats.timerDelays.at(-1),5000);
  c.AddCode_DevicePoll();stats.requests.at(-1).respond(JSON.stringify({error:'slow_down'}),400);
  assert.equal(stats.timerDelays.at(-1),10000);
  c.AddCode_DevicePoll();stats.requests.at(-1).ontimeout();assert.equal(stats.timerDelays.at(-1),10000);
  c.AddCode_Device.expires=Date.now()-1000;c.AddCode_DeviceTick();assert.equal(c.AddCode_Device,null);
  assert.ok(c.document.getElementById('oauth_device_status').textContent.includes(c.STR_LOGIN_EXPIRED));
  c.AddCode_handleKeyDown({keyCode:13});assert.equal(stats.requests.at(-1).url,'https://id.twitch.tv/oauth2/device');
  assert.equal(stored.get('AddUser_UsernameArray'),before);
});
check('Device login rejects a different account, application or missing scopes without erasing old tokens',()=>{
  for(const info of [
    {login:'example_user_extra',client_id:'example-client',scopes:['user:read:follows','user:read:subscriptions','chat:edit','chat:read']},
    {login:'example_user',client_id:'example-other-client',scopes:['user:read:follows','user:read:subscriptions','chat:edit','chat:read']},
    {login:'example_user',client_id:'example-client',scopes:[]}
  ]) {
    const {c,stats,stored,begin}=loginEnv();const before=stored.get('AddUser_UsernameArray');begin();c.AddCode_DevicePoll();
    stats.requests.at(-1).respond(JSON.stringify({access_token:'example-access',refresh_token:'example-refresh',expires_in:3600}));
    stats.requests.at(-1).respond(JSON.stringify(info));
    assert.equal(c.AddCode_Device,null);assert.equal(stored.get('AddUser_UsernameArray'),before);
    assert.ok(c.document.getElementById('oauth_device_status').textContent.includes(c.STR_LOGIN_RETRY));
  }
});
check('An offline restored LIVE channel finishes loading, offers Reload and clears automatic restore',()=>{
  const {c,stats}=env();const noop=()=>{};
  // Restore the real functions that env replaces with terminal counters.
  const originals={};vm.createContext(originals);vm.runInContext(read('app/specific/Play.js'),originals);
  for(const name of ['Play_CheckEndStart','Play_PlayEndStart'])c[name]=originals[name];
  // Recompile in the same context so globals belong to this player.
  for(const name of ['Play_CheckEndStart','Play_PlayEndStart'])vm.runInContext(name+' = '+originals[name].toString(),c);
  for(const name of ['ChatLive_Clear','Play_EndSet','Play_PrepareshowEndDialog','Play_EndText','UserLiveFeed_SetHoldUp',
    'UserLiveFeed_clearHideFeed','UserLiveFeed_ShowFeed','Main_SaveValues'])c[name]=noop;
  c.Main_IsNotBrowser=false;c.Play_isOn=true;c.Play_isLive=true;c.Play_selectedChannel_id_Old=null;
  c.Play_EndDialogEnter=0;c.Main_values.Play_WasPlaying=1;c.Play_state=c.Play_STATE_LOADING_PLAYLIST;c.Play_Headers=[];
  c.Main_values.Play_selectedChannel_id='';c.Play_tokenResponse={value:'example-token',signature:'example-signature'};
  c.Play_loadDataRequest();stats.requests.at(-1).respond('',404);
  assert.equal(c.Play_state,-1);assert.equal(c.Main_values.Play_WasPlaying,0);
  assert.equal(c.document.getElementById('dialog_end_stream').classList.contains('hide'),false);
  assert.equal(c.Play_requests.length,0);assert.equal(stats.prepare,0);
});
check('Native VOD prepares before seeking and starts only after the seek completes',()=>{
  const {c,stats}=env();const order=[];let seekDone,ready;
  c.Play_PlayerMode=c.Play_PLAYER_AUTO;
  c.PlayVod_isOn=true;c.PlayVod_useHls=false;c.PlayVod_playingUrl='https://example.invalid/vod.m3u8';
  c.Main_values.vodOffset=120;c.ChannelVod_DurationSeconds=600;c.Chat_Init=()=>{};
  c.Play_StopAndCloseAndPlay=()=>{};c.Play_avplay.seekTo=(offset,ok)=>{order.push('seek');seekDone=ok;};
  c.Play_avplay.getDuration=()=>600000;
  c.Play_avplay.setBufferingParam=()=>order.push('buffer');c.Play_avplay.prepareAsync=ok=>{order.push('prepare');ready=ok;};
  c.PlayVod_onPlayer(true);assert.deepEqual(order,['buffer','buffer','prepare']);ready();
  assert.deepEqual(order,['buffer','buffer','prepare','seek']);assert.equal(stats.nativePlay,0);
  seekDone();assert.equal(stats.nativePlay,1);
  assert.equal(stats.timerDelays[0],15000);stats.timers[0]();assert.equal(c.PlayVod_useHls,false);
  const other=env();other.c.PlayVod_isOn=true;other.c.Play_HlsSupported=false;other.c.PlayVod_useHls=false;
  other.c.PlayVod_UseHlsFallback('synthetic');assert.equal(other.c.PlayVod_useHls,false);assert.equal(other.stats.terminal,1);
  const normal=env();normal.c.PlayVod_isOn=true;normal.c.PlayVod_useHls=false;
  normal.c.PlayVod_playingUrl='https://example.invalid/vod.m3u8';normal.c.ChannelVod_DurationSeconds=600;
  normal.c.Play_avplay.getDuration=()=>600000;
  normal.c.PlayVod_onPlayer();normal.stats.pendingReady[0]();assert.equal(normal.stats.nativePlay,1);
  normal.stats.timers[0]();assert.equal(normal.c.PlayVod_useHls,false);
});
check('Refresh follows user identity across main-account changes, removal and timer callbacks',()=>{
  const {c,stats}=loginEnv();const noop=()=>{};
  c.AddUser_UsernameArray[0].id='example-a';
  c.AddUser_UsernameArray.push({id:'example-b',name:'second',display_name:'Second',access_token:'example-second-access',refresh_token:'example-second-refresh',expires_in:3600});
  c.AddUser_UpdateSidepanel=noop;let callback=0;
  c.AddCode_Refreshtimeout(0);const timer=stats.timers.at(-1);
  c.AddCode_refreshTokens(0,0,()=>callback++,null);const request=stats.requests.at(-1);
  c.AddUser_UserMakeOne(1);
  request.respond(JSON.stringify({access_token:'example-renewed',refresh_token:'example-renewed-refresh',expires_in:3600,scope:Array.from(c.AddCode_Scopes)}));
  assert.equal(c.AddUser_UsernameArray[0].access_token,'example-second-access');
  assert.equal(c.AddUser_UsernameArray[1].access_token,'example-renewed');assert.equal(callback,0);
  timer();const refresh=stats.requests.at(-1);assert.ok(refresh.url.includes('example-renewed-refresh'));
  c.AddUser_UsernameArray.splice(1,1);const count=stats.requests.length;
  refresh.respond('',500);assert.equal(stats.requests.length,count);timer();assert.equal(stats.requests.length,count);
});
check('Paused chat retains only the recent window and resumes with bounded rendering',()=>{
  const {c}=env();vm.runInContext(read('app/specific/ChatLive.js'),c);
  c.Chat_CleanMax=60;c.ChatLive_Messages=[[],[]];c.ChatLive_Playing=false;
  for(let i=0;i<20000;i++)c.ChatLive_LineAdd({chat_number:0,message:String(i)});
  assert.equal(c.ChatLive_Messages[0].length,60);assert.equal(c.ChatLive_Messages[0][0].message,'19940');
  const shown=[];c.ChatLive_ElemntAdd=m=>shown.push(m.message);c.ChatLive_LineAddCounter=[0,0];c.Chat_Clean=()=>{};
  c.ChatLive_Playing=true;c.ChatLive_MessagesRunAfterPause();assert.equal(shown.length,60);assert.equal(shown.at(-1),'19999');
  assert.equal(c.ChatLive_Messages[0].length,0);
});
check('IRC WebSocket batches parse every message and answer PING, including malformed lines',()=>{
  const {c}=env();vm.runInContext(read('app/thirdparty/irc-message.js'),c);vm.runInContext(read('app/specific/ChatLive.js'),c);
  const messages=[],sent=[];c.WebSocket=function(){this.send=s=>sent.push(s);};c.ChatLive_SetCheck=()=>{};
  c.Chat_Id[0]=1;c.ChatLive_loadChatSuccess=m=>messages.push(m.params.at(-1));c.ChatLive_loadChatRequest(0,1);
  c.ChatLive_socket[0].onmessage({data:':alice!alice@a PRIVMSG #example :first\r\n:bob!bob@b PRIVMSG #example :second\r\nPING :tmi.twitch.tv\r\n'});
  assert.deepEqual(messages,['first','second']);assert.equal(sent.length,1);assert.ok(sent[0].startsWith('PONG '));
  const parse=c.parseIRC;c.parseIRC=line=>line==='invalid'?null:parse(line);
  c.ChatLive_socket[0].onmessage({data:'invalid\r\nPING :tmi.twitch.tv\r\n'});assert.equal(sent.length,2);
});
check('Authenticated chat completes welcome, capabilities and JOIN with separate IRC lines',()=>{
  const {c,stats}=env();vm.runInContext(read('app/thirdparty/irc-message.js'),c);vm.runInContext(read('app/specific/ChatLive.js'),c);
  const sent=[],pending=new Map();let timer=0;
  c.WebSocket=function(){this.send=line=>sent.push(line);this.readyState=1;};
  c.Main_setTimeout=(fn,delay,old)=>{pending.delete(old);pending.set(++timer,{fn,delay});return timer;};
  c.Main_clearTimeout=id=>pending.delete(id);c.Main_setInterval=()=>1;
  c.ChatLiveControls_RefreshRoomState=()=>{};c.ChatLive_LineAdd=()=>{};c.Play_ChatDelayPosition=0;
  c.Chat_Id[0]=1;c.useToken[0]=true;c.ChatLive_selectedChannel[0]='example_channel';
  c.AddUser_UsernameArray=[{name:'example_user',display_name:'Example',access_token:'example-access'}];
  c.ChatLive_loadChatRequest(0,1);const socket=c.ChatLive_socket[0];socket.onopen();
  assert.ok(sent.includes('NICK example_user'));
  socket.onmessage({data:':tmi.twitch.tv 001 example_user :Welcome, GLHF!\r\n:tmi.twitch.tv 002 example_user :Your host is tmi.twitch.tv\r\n'});
  assert.ok(sent.includes('CAP REQ :twitch.tv/tags twitch.tv/commands'));
  socket.onmessage({data:':tmi.twitch.tv CAP * ACK :twitch.tv/tags twitch.tv/commands\r\n'});
  const join=pending.get(c.ChatLive_JoinID[0]);pending.delete(c.ChatLive_JoinID[0]);join.fn();
  assert.ok(sent.includes('JOIN #example_channel'));
  socket.onmessage({data:':example_user!example_user@host JOIN #example_channel\r\n@emote-only=0;followers-only=-1;r9k=0;slow=0;subs-only=0 :tmi.twitch.tv ROOMSTATE #example_channel\r\n'});
  assert.equal(c.ChatLive_loaded[0],true);assert.equal(c.ChatLive_RoomState[0].slow,0);
  assert.equal(pending.has(c.ChatLive_JoinID[0]),false);
  for(const entry of pending.values())entry.fn();assert.equal(c.ChatLive_loaded[0],true);
});
check('HLS VOD consumes its restored seek and periodically saves the current position',()=>{
  const {c}=env();const saved=[];c.Main_SaveValues=()=>saved.push(c.Main_values.vodOffset);
  c.PlayVod_isOn=true;c.PlayVod_useHls=true;c.PlayClip_HasVOD=false;c.Main_values.vodOffset=120;
  c.PlayVod_BindHlsListeners();c.Play_avplay_hls_player.dispatch('loadedmetadata');assert.equal(c.Play_avplay_hls_player.currentTime,120);
  c.PlayVod_currentTime=300000;c.PlayVod_SaveOffset();c.PlayVod_currentTime=360000;c.PlayVod_SaveOffset();
  assert.deepEqual(saved,[300,360]);assert.equal(c.Main_values.vodOffset,0);
  c.ChannelVod_DurationSeconds=3600;c.PlayVod_TimeToJump=600;c.PlayVod_jump();
  c.Play_avplay_hls_player.dispatch('seeked');
  c.Play_avplay_hls_player.currentTime=900;c.Play_avplay_hls_player.dispatch('timeupdate');c.PlayVod_SaveOffset();
  c.Play_avplay_hls_player.currentTime=960;c.Play_avplay_hls_player.dispatch('timeupdate');c.PlayVod_SaveOffset();
  assert.deepEqual(saved,[300,360,600,900,960]);assert.equal(c.Main_values.vodOffset,0);
});
check('From Start navigates and seeks in HLS and Native VOD without changing clip controls',()=>{
  const {c,stats}=env();c.PlayVod_isOn=true;c.PlayVod_useHls=true;c.PlayClip_HasVOD=false;
  c.PlayVod_state=c.Play_STATE_PLAYING;c.PlayVod_PanelY=1;c.PlayClip_EnterPos=0;
  c.KEY_LEFT=37;c.KEY_RIGHT=39;c.KEY_ENTER=13;c.UserLiveFeed_isFeedShow=()=>false;
  c.Play_isPanelShown=()=>true;c.Play_isVodDialogShown=()=>false;
  c.Main_SaveValues=()=>{};c.PlayVod_ProgresBarrUpdate=()=>{};
  c.ChannelVod_DurationSeconds=3600;c.Play_avplay_hls_player.currentTime=600;
  c.PlayVod_handleKeyDown({keyCode:37});
  assert.ok(c.document.getElementById('vod_start_button').classList.contains('progress_bar_div_focus'));
  c.PlayVod_handleKeyDown({keyCode:13});
  assert.equal(c.Play_avplay_hls_player.currentTime,0);assert.equal(stats.videoPlay,1);
  c.PlayVod_handleKeyDown({keyCode:39});
  assert.ok(c.document.getElementById('pause_button').classList.contains('progress_bar_div_focus'));
  assert.ok(!c.document.getElementById('vod_start_button').classList.contains('progress_bar_div_focus'));
  c.PlayVod_useHls=false;let nativeState='PLAYING';const seeks=[];
  c.Play_avplay.getState=()=>nativeState;c.Play_avplay.pause=()=>{nativeState='PAUSED';};
  c.Play_avplay.play=()=>{nativeState='PLAYING';};c.Play_avplay.seekTo=(value,ok)=>{seeks.push(value);ok();};
  c.PlayVod_JumpToStart();assert.deepEqual(seeks,[1000]);assert.equal(nativeState,'PLAYING');
  c.PlayVod_useHls=true;c.Play_avplay_hls_player.currentTime=500;c.Play_BufferDialogVisible=()=>true;
  c.PlayVod_JumpToStart();assert.equal(c.Play_avplay_hls_player.currentTime,500);assert.equal(stats.videoPlay,1);
  c.PlayVod_isOn=false;c.PlayClip_isOn=true;c.PlayClip_EnterPos=-1;c.PlayVod_IconsBottonFocus();
  assert.ok(c.document.getElementById('back_button').classList.contains('progress_bar_div_focus'));
  assert.ok(!c.document.getElementById('vod_start_button').classList.contains('progress_bar_div_focus'));
});
check('Growing HLS VOD stays at its beginning while live playback still catches up',()=>{
  const {c}=env();const previousSelf=global.self;global.self=global;
  try {
    for(const vod of [false,true]) {
      c.PlayVod_isOn=vod;
      const player=new realHls(c.Play_GetHlsConfig());
      try {
        Object.defineProperty(player,'liveSyncPosition',{value:894});
        const media={currentTime:0,duration:900,readyState:4};
        player.streamController.media=media;player.streamController._hasEnoughToStart=true;
        player.streamController.synchronizeToLiveEdge({fragmentStart:0,edge:900,targetduration:2});
        assert.equal(media.currentTime,vod?0:894);
        player.streamController.media=null;
      } finally {player.destroy();}
    }
  } finally {if(previousSelf===undefined)delete global.self;else global.self=previousSelf;}
});
check('Adding an alphabetically earlier account starts authentication for that account after sorting',()=>{
  const {c}=loginEnv();const noop=()=>{};
  c.AddUser_UsernameArray=[{name:'main',display_name:'Main'},{name:'zulu',display_name:'Zulu'}];
  c.AddUser_exit=noop;c.AddCode_DeviceStart=noop;c.AddUser_LoginMethod='device';
  c.AddUser_SaveNewUser(JSON.stringify({data:[{login:'alice',display_name:'Alice',id:'example-a'}]}));
  assert.equal(c.AddUser_UsernameArray[c.Main_values.Users_AddcodePosition].name,'alice');
});
check('VOD chat renders the final waiting message before ending the page',()=>{
  const {c}=env();vm.runInContext(read('app/specific/ChatVod.js'),c);const shown=[];
  c.ChatLive_ElemntAdd=m=>shown.push(m.message);c.Main_clearInterval=()=>{};
  c.Chat_Messages=[{time:0,message:'first'},{time:10,message:'last'}];c.Chat_cursor='';
  c.PlayVod_currentTime=5000;c.Main_Addline(1);assert.deepEqual(shown,['first']);
  c.PlayVod_currentTime=15000;c.Main_Addline(1);assert.deepEqual(shown,['first','last']);
  c.Main_Addline(1);assert.equal(c.Chat_hasEnded,true);
  c.Chat_hasEnded=false;c.Chat_Id=[1];c.Chat_cursor='previous';c.Chat_MessagesNext=[];
  c.Chat_loadChatSuccess(JSON.stringify({data:{video:{comments:{edges:[
    {cursor:'first-cursor',node:{id:'a',commenter:null}},
    {cursor:'last-cursor',node:{id:'b',commenter:null}}
  ]}}}}),1);
  assert.equal(c.Chat_cursor,'last-cursor');
});
check('Slow VOD chat pagination keeps one request, respects retries and rejects cancelled replies',()=>{
  const {c,stats}=env();vm.runInContext(read('app/specific/ChatVod.js'),c);
  const pending=new Map();let timer=0;
  c.Main_setTimeout=(fn,delay,old)=>{pending.delete(old);pending.set(++timer,fn);return timer;};
  c.Main_clearTimeout=id=>pending.delete(id);c.Main_clearInterval=()=>{};
  for(const name of ['Main_emptyWithEle','ChatLive_ClearIds','ChatLive_resetChatters','Chat_Clean','ChatLive_ElemntAdd'])c[name]=()=>{};
  c.Main_Slice=arr=>Array.from(arr);c.Chat_Id=[1];c.Chat_cursor='cursor-a';c.Chat_Messages=[{time:1,message:'first'}];
  c.PlayVod_currentTime=60000;c.Main_values.ChannelVod_vodId='example-vod';
  c.PlayClip_BaseClipUrl='https://example.invalid/gql';c.Main_clientIdHeader='Client-ID';c.Chat_token='example-client';c.DefaultHttpGetTimeout=10000;
  c.Chat_loadChatNext(1);c.Main_Addline(1);
  for(let tick=0;tick<4;tick++)c.Main_Addline(1);
  assert.equal(stats.requests.length,1);
  stats.requests[0].respond('',500);for(let tick=0;tick<4;tick++)c.Main_Addline(1);
  assert.equal(stats.requests.length,1);assert.equal(pending.size,1);
  const retry=pending.get(c.Chat_loadChatNextId);pending.clear();retry();assert.equal(stats.requests.length,2);
  const old=stats.requests[1];old.abort=function(){this.aborted=true;this.respond('',0);};
  c.Chat_Clear();assert.ok(old.aborted);assert.equal(c.Chat_nextRequest,null);assert.equal(pending.size,0);
  c.Chat_Id[0]=2;c.Chat_cursor='cursor-new';c.Chat_loadChatNext(2);const current=stats.requests[2];
  old.respond(JSON.stringify({data:{video:{comments:{edges:[{cursor:'stale',node:{id:'stale',commenter:null}}]}}}}));
  assert.equal(c.Chat_cursor,'cursor-new');assert.equal(c.Chat_nextRequest,current);
  current.respond(JSON.stringify({data:{video:{comments:{edges:[{cursor:'cursor-next',node:{id:'current',commenter:null}}]}}}}));
  assert.equal(c.Chat_cursor,'cursor-next');assert.equal(c.Chat_nextRequest,null);
  c.Chat_loadChatNext(2);assert.equal(JSON.parse(stats.requests[3].body).variables.cursor,'cursor-next');
});
check('Auto VOD probes its rendition and ignores a response after closing',()=>{
  for(const fmp4 of [false,true]) {
    const {c,stats}=env();c.Play_PlayerMode=c.Play_PLAYER_AUTO;c.PlayVod_isOn=true;c.PlayVod_useHls=false;
    c.PlayVod_playingUrl='https://example.invalid/vod.m3u8';c.ChannelVod_DurationSeconds=600;
    c.PlayVod_onPlayer();assert.equal(stats.prepare,0);assert.equal(stats.requests.length,1);
    stats.requests[0].respond('#EXTM3U\n'+(fmp4?'#EXT-X-MAP:URI="init.mp4"\n':'')+'#EXTINF:2,\nsegment');
    assert.equal(c.PlayVod_useHls,fmp4);assert.equal(stats.prepare,fmp4?0:1);
    assert.equal(c.document.getElementById('stream_player_mode').textContent,fmp4?'HLS':'Native');
    assert.equal(c.Play_requests.length,0);
  }
  const {c,stats}=env();c.Play_PlayerMode=c.Play_PLAYER_AUTO;c.PlayVod_isOn=true;c.PlayVod_useHls=false;
  c.PlayVod_playingUrl='https://example.invalid/vod.m3u8';c.PlayVod_onPlayer();const old=stats.requests[0];
  c.Play_offPlayer();c.PlayVod_isOn=false;old.respond('#EXTM3U\n#EXT-X-MAP:URI="init.mp4"');
  assert.equal(stats.prepare,0);assert.equal(stats.videoPlay,0);
});
check('Forced Native VOD stops with an error instead of switching to HLS',()=>{
  const {c,stats}=env();c.Play_PlayerMode=c.Play_PLAYER_NATIVE;c.PlayVod_isOn=true;c.PlayVod_useHls=false;
  c.PlayVod_UseHlsFallback('synthetic');assert.equal(c.PlayVod_useHls,false);
  assert.equal(stats.videoPlay,0);assert.equal(stats.terminal,1);assert.equal(stats.warning,1);
});
check('Changing Native VOD quality seeks back to the last playback position',()=>{
  const {c,stats}=env();vm.runInContext(read('app/specific/PlayClip.js'),c);
  c.Play_MakeControls();c.Play_PlayerMode=c.Play_PLAYER_NATIVE;c.PlayVod_isOn=true;c.PlayVod_useHls=false;
  c.ChannelVod_DurationSeconds=3600;c.PlayVod_listener.oncurrentplaytime(1200000);
  c.PlayVod_qualities=[{id:'720p',url:'https://example.invalid/720p',band:'',codec:'avc'}];c.PlayVod_qualityIndex=0;
  let seek;c.Play_avplay.seekTo=(ms,ok)=>{seek=ms;ok();};
  c.Play_controls[c.Play_controlsQuality].enterKey(2);stats.pendingReady[0]();
  assert.equal(seek,1200000);assert.equal(stats.nativePlay,1);
});
check('Delayed VOD metadata preserves playback time and obsolete metadata is ignored',()=>{
  const {c}=env();const requests=[];
  c.Main_helix_api='https://example.invalid/';
  c.PlayVod_isOn=true;c.Main_values.ChannelVod_vodId='example';c.Main_values.vodOffset=0;c.PlayVod_currentTime=600000;
  c.BasexmlHttpGet=(...args)=>requests.push(args);c.twemoji={parse:s=>s};c.Play_partnerIcon=()=>{};
  c.Main_videoCreatedAt=()=>'';c.Main_addCommas=x=>x;c.AddUser_UserIsSet=()=>false;c.Play_hideFollow=()=>{};c.Play_EndSet=()=>{};
  let progress;c.PlayVod_ProgresBarrUpdate=pos=>progress=pos;
  const response=JSON.stringify({data:[{title:'Example',language:'en',duration:'1h0m0s',created_at:'',view_count:1,user_name:'Example',user_id:'id',user_login:'example'}]});
  c.PlayVod_updateVodInfo();requests[0][4](response);assert.equal(c.PlayVod_currentTime,600000);assert.equal(progress,600);
  c.PlayVod_updateVodInfo();c.Play_InvalidateSession();c.PlayVod_currentTime=900000;requests[1][4](response);
  assert.equal(c.PlayVod_currentTime,900000);assert.equal(progress,600);
});
check('Resuming a VOD reloads missing metadata and rejects stale game and logo responses',()=>{
  const {c,stats}=env(),requests=[];c.PlayVod_isOn=true;c.Main_values.ChannelVod_vodId='example';
  vm.runInContext(read('app/specific/PlayClip.js'),c);
  c.BasexmlHttpGet=(...args)=>requests.push(args);c.Main_helix_api=c.PlayClip_BaseClipUrl='https://example.invalid/';
  c.Main_clientIdHeader='Client-ID';c.Main_Headers_Backup=[['Client-ID','example']];
  c.PlayVod_loadData=c.Play_UpdateVideoStatus=()=>{};
  c.Play_controls[c.Play_controlsGameCont]={setLable:()=>{}};
  c.PlayVod_SetStart();c.Play_InvalidateSession();c.PlayVod_ResumeAfterOnline();
  requests[0][4]('{"data":[]}');assert.equal(requests.length,2);
  requests[1][5]();assert.match(requests[2][0],/videos\?id=example/);
  const game=name=>JSON.stringify({data:{video:{game:{id:'1',displayName:name}}}});
  stats.requests[1].respond(game('new'));stats.requests[0].respond(game('old'));
  assert.ok(stats.requests[0].aborted);assert.equal(c.ChannelVod_game,'new');
});
check('A subscription warning or check cannot close a different VOD',()=>{
  const {c,stats}=loginEnv();c.PlayVod_isOn=true;c.Main_kraken_api='https://example.invalid/';
  c.Main_TwitchV5Flag_I='';c.Main_OAuth='';c.Main_Bearer_User_Headers.push(['Accept','application/json']);
  let closed=0;c.PlayVod_shutdownStream=()=>closed++;
  c.AddCode_CheckSub();stats.requests[0].respond('',422);const timeout=stats.timers.at(-1);
  c.AddCode_CheckSub();c.Play_InvalidateSession();timeout();stats.requests[1].respond('',422);
  assert.equal(stats.warning,1);assert.equal(closed,0);
  c.PlayVod_NotSub();stats.timers.at(-1)();assert.equal(closed,1);
});
check('VOD requests increase their own timeout on retry independently of LIVE',()=>{
  const {c,stats}=env();c.PlayVod_isOn=true;c.PlayVod_state=c.Play_STATE_LOADING_TOKEN;
  c.Play_loadingDataTimeout=8000;c.Play_Headers=[];c.Play_vod_token='example';c.PlayVod_loadData();
  stats.requests[0].respond('',503);assert.deepEqual(stats.requests.map(r=>r.timeout),[2000,2250]);
});
check('From Start removes the old resume position after a successful seek only',()=>{
  const {c}=env();c.PlayVod_isOn=true;c.PlayVod_useHls=true;c.PlayClip_HasVOD=false;
  c.Main_values.ChannelVod_vodId='example';c.ChannelVod_DurationSeconds=3600;c.Main_SaveValues=()=>{};
  c.PlayVod_BindHlsListeners();
  c.PlayVod_VodIds['#example']=1200;c.PlayVod_JumpToStart();
  assert.equal(c.PlayVod_VodIds['#example'],1200);
  c.Play_avplay_hls_player.currentTime=900;c.Play_avplay_hls_player.dispatch('seeked');
  assert.equal(c.PlayVod_VodIds['#example'],900);assert.equal(c.Chat_offset,900);assert.equal(c.PlayVod_currentTime,900000);
  c.PlayVod_JumpToStart();
  c.Play_avplay_hls_player.dispatch('seeked');assert.equal(c.PlayVod_VodIds['#example'],undefined);
  c.PlayVod_VodIds['#example']=1200;c.Play_BufferDialogVisible=()=>true;
  c.PlayVod_JumpToStart();assert.equal(c.PlayVod_VodIds['#example'],1200);
});
check('Clip malformed qualities, missing roles and unavailable VOD offsets do not throw',()=>{
  const {c,stats}=env();vm.runInContext(read('app/specific/PlayClip.js'),c);c.PlayClip_isOn=true;
  c.ChannelClip_language='en';
  c.PlayClip_QualityGenerate(JSON.stringify({data:{clip:null}}));assert.equal(stats.terminal,1);
  c.PlayClip_QualityGenerate(JSON.stringify({data:{clip:{playbackAccessToken:{},videoQualities:[]}}}));assert.equal(stats.terminal,2);
  c.PlayClip_isOn=true;c.Play_partnerIcon=()=>{};c.Play_LoadLogo=()=>{};c.Main_getElementById=id=>c.document.getElementById(id);
  c.PlayClip_loadVodOffsettResult(JSON.stringify({data:{clip:{broadcaster:{displayName:'Example',roles:null}}}}));
  assert.equal(c.Main_values.Main_selectedChannelPartner,false);
  c.PlayClip_OpenVodEndError=()=>stats.warning++;const before=stats.warning;
  c.PlayClip_loadVodOffsetStartVodResult(JSON.stringify({data:{clip:{videoOffsetSeconds:null}}}));assert.equal(stats.warning,before+1);
});
check('Separate Play and Pause keys use the clip backend and skip nonexistent VOD chat',()=>{
  const {c}=env();vm.runInContext(read('app/specific/PlayClip.js'),c);c.PlayClip_state=c.PlayClip_STATE_PLAYING;
  vm.runInContext(read('app/general/TVKeyValue.js'),c);
  c.KEY_LEFT=37;c.KEY_RIGHT=39;c.KEY_ENTER=13;
  c.KEY_PLAY=415;c.KEY_PAUSE=19;c.PlayClip_HasVOD=false;const modes=[];let chat=0;
  c.Play_KeyPause=mode=>modes.push(mode);c.Chat_Play=()=>chat++;c.Chat_Pause=()=>chat++;c.Play_isNotplaying=()=>true;
  c.PlayClip_handleKeyDown({keyCode:415});c.Play_isNotplaying=()=>false;c.PlayClip_handleKeyDown({keyCode:19});
  assert.deepEqual(modes,[3,3]);assert.equal(chat,0);
});
check('Error end dialogs remain open while normal completion still counts down',()=>{
  const {c,stats}=env(),originals={};vm.createContext(originals);vm.runInContext(read('app/specific/Play.js'),originals);
  c.PlayClip_STATE_PLAYING=2;
  c.Play_PlayEndStart=vm.runInContext('('+originals.Play_PlayEndStart.toString()+')',c);
  c.Play_PrepareshowEndDialog=()=>{};c.Play_showEndDialog=()=>{};c.Play_EndSettingsCounter=3;
  c.Play_PlayEndStart(2,true);assert.equal(c.Play_EndTextCounter,-2);assert.equal(stats.timers.length,0);
  c.Play_PlayEndStart(2);assert.equal(c.Play_EndTextCounter,3);assert.ok(stats.timers.length>0);
});
check('An empty followed LIVE list finishes without requesting usersundefined',()=>{
  const {c,stats}=env();vm.runInContext(read('app/specific/UserLiveFeed.js'),c);let ended=0;
  c.UserLiveFeed_loadDataSuccessEnd=(rows,logos)=>{assert.equal(rows.length,0);ended++;};
  c.UserLiveFeed_loadDataSuccess(JSON.stringify({data:[]}));assert.equal(ended,1);assert.equal(stats.requests.length,0);
});
check('Leaving VOD and clip end dialogs removes the corresponding key handler',()=>{
  const {c}=env();vm.runInContext(read('app/specific/PlayClip.js'),c);vm.runInContext(read('app/general/TVKeyValue.js'),c);
  c.Play_isEndDialogVisible=()=>true;c.Play_isVodDialogShown=()=>false;c.Play_EndFocus=false;c.Play_SavePlayData=()=>{};
  c.UserLiveFeed_ids=[];let handler;c.Main_OpenLiveStream=(id,ids,fn)=>handler=fn;
  c.PlayVod_state=c.Play_STATE_PLAYING;c.PlayVod_handleKeyDown({keyCode:c.KEY_ENTER});assert.equal(handler,c.PlayVod_handleKeyDown);
  c.PlayClip_state=c.PlayClip_STATE_PLAYING;c.PlayClip_handleKeyDown({keyCode:c.KEY_ENTER});assert.equal(handler,c.PlayClip_handleKeyDown);
});
check('Settings labels retain their meanings and chatters has its own three choices',()=>{
  const {c}=env();vm.runInContext(read('app/languages/en_US.js'),c);c.en_USLang();
  vm.runInContext(read('app/specific/Settings.js'),c);c.Settings_DivOptionChangeLang=()=>{};c.Languages_SetLang=()=>{};
  for(const key of ['restor_playback','videos_animation','enter_refresh'])c.Settings_value[key].defaultValue=1;
  c.Settings_SetStrings();
  assert.equal(c.Settings_Obj_values('restor_playback'),c.STR_YES);assert.equal(c.Settings_Obj_values('videos_animation'),c.STR_YES);
  assert.equal(c.Settings_Obj_values('enter_refresh'),c.STR_NO);
  c.Settings_value.show_chatters.defaultValue=2;c.Settings_value.chat_timestamp.defaultValue=0;
  let dialog;c.Settings_DialogShow=obj=>dialog=obj;c.Settings_DialogShowChat();
  assert.equal(dialog.show_chatters.defaultValue,2);assert.equal(dialog.show_chatters.values.length,3);
  assert.equal(dialog.show_chatters.values[2],c.STR_SHOW_IN_CHAT_VIEWERS);
});
check('Native VOD fallback preserves position and ignores events from its old listener',()=>{
  const {c,stats}=env();
  c.PlayVod_isOn=true;c.PlayVod_useHls=false;c.Play_PlayerMode=c.Play_PLAYER_AUTO;
  c.PlayVod_playingUrl='https://example.invalid/vod';c.ChannelVod_DurationSeconds=3600;
  let listener;
  c.Play_avplay.setListener=callbacks=>listener=callbacks;
  c.Play_avplay.getDuration=()=>3600000;
  c.PlayVod_onPlayer(true);
  stats.pendingReady[0]();
  listener.oncurrentplaytime(1200000);
  listener.onerror('PLAYER_ERROR_CONNECTION_FAILED');
  c.Play_avplay_hls_player.dispatch('loadedmetadata');
  assert.equal(c.Play_avplay_hls_player.currentTime,1200);
  assert.equal(c.document.getElementById('stream_player_mode').textContent,'HLS');

  c.Play_offPlayer();c.PlayVod_isOn=false;c.Play_isOn=true;c.Play_LiveUseHls=true;
  c.Play_PlayHLSUrl('https://example.invalid/live');
  const live=c.hls;
  c.PlayVod_useHls=false;
  listener.onerror('PLAYER_ERROR_CONNECTION_FAILED');
  listener.onstreamcompleted();
  assert.equal(c.hls,live);
  assert.equal(stats.terminal,0);

  c.Play_isOn=false;c.PlayVod_isOn=true;c.PlayVod_playingUrl='https://example.invalid/new';
  c.PlayVod_onPlayer(true);
  const oldAttempt=listener;
  c.PlayVod_onPlayer(true);
  oldAttempt.onerror('PLAYER_ERROR_CONNECTION_FAILED');
  assert.equal(c.PlayVod_useHls,false);
});
check('Native From Start retains saved progress until seek succeeds',()=>{
  const {c,stats}=env();
  c.PlayVod_isOn=true;c.PlayVod_useHls=false;c.Play_PlayerMode=c.Play_PLAYER_NATIVE;c.PlayClip_HasVOD=false;
  c.Main_values.ChannelVod_vodId='example';c.ChannelVod_DurationSeconds=3600;
  c.PlayVod_currentTime=1200000;c.PlayVod_VodIds['#example']=1200;
  const saves=[];
  c.Main_SaveValues=()=>saves.push(c.Main_values.vodOffset);
  let succeed,fail;
  c.Play_avplay.seekTo=(ms,ok,error)=>{assert.equal(ms,1000);succeed=ok;fail=error;};
  c.PlayVod_JumpToStart();
  assert.equal(c.PlayVod_VodIds['#example'],1200);assert.equal(c.PlayVod_currentTime,1200000);
  fail();
  assert.equal(stats.terminal,1);assert.equal(c.PlayVod_VodIds['#example'],1200);
  assert.equal(c.PlayVod_currentTime,1200000);assert.deepEqual(saves,[]);
  c.PlayVod_JumpToStart();succeed();
  assert.equal(c.PlayVod_VodIds['#example'],undefined);assert.equal(c.PlayVod_currentTime,0);
  assert.deepEqual(saves,[0]);assert.equal(stats.nativePlay,1);
});
check('Replay requests fresh playback data when qualities were unavailable',()=>{
  for (const type of [2,3]) {
    const {c,stats}=env();
    vm.runInContext(read('app/specific/PlayClip.js'),c);
    const noop=()=>{};
    for (const name of ['PlayVod_SetStart','PlayVod_updateStreamerInfoValues','Main_replaceClassEmoji',
      'PlayClip_UpdateGameInfo','Play_IconsResetFocus','Main_SaveValues','Main_handleKeyUp','Play_EndSet',
      'UserLiveFeed_Hide','Chat_NoVod','PlayClip_loadVodOffsett','PlayClip_SetOpenVod','PlayClip_UpdateNext',
      'Play_hideFollow']) c[name]=noop;
    c.AddUser_UserIsSet=()=>false;c.Main_values.ChannelVod_vodId=type===2?'example':null;
    Object.assign(c,{ChannelVod_DurationSeconds:3600,ChannelVod_title:'Test VOD',ChannelVod_game:'',ChannelVod_createdAt:'',ChannelVod_views:0,ChannelClip_title:'Test clip',ChannelClip_createdAt:'',ChannelClip_views:0});
    c.Play_Headers=[];c.Play_vod_token=JSON.stringify({videoId:'%x'});
    c.ChannelClip_playUrl='example';c.Main_clientIdHeader='Client-ID';c.Main_Headers_Backup=[['Client-ID','example']];
    c.Play_controls[c.Play_controlsOpenVod]={setLable:noop};c.Play_controls[c.Play_controlsChanelCont]={setLable:noop};
    c.Play_Endcounter=0;c.Play_EndDialogPressed(type);
    assert.equal(stats.requests.length,1);
    assert.equal(stats.requests[0].method,'POST');
    assert.ok(stats.requests[0].body.includes('example'));
  }
});
check('VOD replay never reuses cached qualities from a previous VOD',()=>{
  const {c,stats}=env();const noop=()=>{};
  for (const name of ['PlayVod_SetStart','PlayVod_updateStreamerInfoValues','Main_replaceClassEmoji',
    'PlayClip_UpdateGameInfo','PlayClip_HideShowNext','Play_IconsResetFocus','Main_SaveValues','Main_handleKeyUp','Play_EndSet',
    'UserLiveFeed_Hide','Play_hideFollow','Chat_Clear','Play_ClearPlayer','Main_updateclock','Main_OpenSearch',
    'PlayVod_ProgresBarrUpdate','Play_showVodDialog','Play_exitMain']) c[name]=noop;
  c.AddUser_UserIsSet=()=>false;c.Play_Headers=[];c.Play_vod_token=JSON.stringify({videoId:'%x'});
  c.Play_controls[c.Play_controlsChanelCont]={setLable:noop};
  Object.assign(c,{ChannelVod_DurationSeconds:3600,ChannelVod_title:'Test',ChannelVod_game:'',ChannelVod_createdAt:'',ChannelVod_views:0});
  c.PlayVod_isOn=true;c.Main_values.ChannelVod_vodId='vod-a';c.PlayVod_state=c.Play_STATE_LOADING_PLAYLIST;
  c.PlayVod_loadDataSuccess('#EXTM3U\n'+rendition('720p',1280,720));
  assert.equal(c.PlayVod_qualities.length,1);assert.equal(c.PlayVod_qualitiesVodId,'vod-a');
  const urlA=c.PlayVod_qualities[0].url;
  c.Play_OpenSearch(2);
  assert.equal(c.PlayVod_qualities.length,0);assert.equal(c.PlayVod_qualitiesVodId,null);
  c.PlayVod_qualities=[{id:'720p',url:urlA}];c.PlayVod_qualitiesVodId='vod-a';
  c.Main_values.ChannelVod_vodId='vod-b';
  c.PlayVod_Start();
  assert.equal(c.PlayVod_qualities.length,0);
  const reqBefore=stats.requests.length;const prepareBefore=stats.prepare;const playBefore=stats.videoPlay;
  c.Play_Endcounter=0;c.Play_EndDialogPressed(2);
  assert.equal(c.PlayVod_replay,false);
  assert.equal(stats.requests.length,reqBefore+1);
  assert.ok(stats.requests.at(-1).body.includes('vod-b'));
  assert.equal(stats.prepare,prepareBefore);assert.equal(stats.videoPlay,playBefore);
  assert.notEqual(c.PlayVod_playingUrl,urlA);
});
check('Closing during Auto VOD replay does not block loading the next VOD',()=>{
  const {c,stats}=env();const noop=()=>{};
  for (const name of ['PlayVod_SetStart','PlayVod_updateStreamerInfoValues','Main_replaceClassEmoji',
    'PlayClip_UpdateGameInfo','PlayClip_HideShowNext','Play_IconsResetFocus','Main_SaveValues','Main_handleKeyUp','Play_EndSet',
    'UserLiveFeed_Hide','Play_hideFollow','Chat_Clear','Play_ClearPlayer','Play_exitMain']) c[name]=noop;
  c.AddUser_UserIsSet=()=>false;c.Play_Headers=[];c.Play_vod_token=JSON.stringify({videoId:'%x'});
  c.Play_controls[c.Play_controlsChanelCont]={setLable:noop};
  Object.assign(c,{ChannelVod_DurationSeconds:3600,ChannelVod_title:'Test',ChannelVod_game:'',ChannelVod_createdAt:'',ChannelVod_views:0});
  c.Play_PlayerMode=c.Play_PLAYER_AUTO;c.PlayVod_isOn=true;c.Main_values.ChannelVod_vodId='vod-a';
  c.PlayVod_qualities=[{id:'720p',url:'https://example.invalid/vod-a.m3u8',band:'',codec:''}];
  c.PlayVod_qualitiesVodId='vod-a';
  c.Play_Endcounter=0;c.Play_EndDialogPressed(2);
  assert.equal(stats.requests.length,1);assert.equal(stats.requests[0].url,'https://example.invalid/vod-a.m3u8');
  c.PlayVod_shutdownStream();
  assert.equal(stats.requests[0].aborted,true);assert.equal(c.PlayVod_replay,false);
  c.Main_values.ChannelVod_vodId='vod-b';c.PlayVod_Start();
  assert.equal(stats.warning,0);assert.equal(stats.terminal,0);
  assert.equal(stats.requests.length,2);assert.ok(stats.requests[1].body.includes('vod-b'));
});
check('A forbidden channel cannot end a different LIVE session',()=>{
  const {c,stats}=env();c.Play_isOn=true;c.Play_ForbiddenLive();
  c.Play_offPlayer();c.Play_isOn=true;
  stats.timers[0]();
  assert.equal(stats.terminal,0);
});
check('Hiding a VOD cancels its pending playlist and leaving cancels offline resume',()=>{
  const {c,stats}=env();
  c.Chat_Pause=c.Play_ClearPlayer=c.UserLiveFeed_Hide=c.Main_SaveValues=c.Play_EndSet=c.Chat_Clear=()=>{};
  c.Main_values.ChannelVod_vodId='example';c.Main_values.vodOffset=1800;
  c.PlayVod_isOn=true;c.PlayVod_useHls=true;c.ChannelVod_DurationSeconds=3600;
  c.PlayVod_state=c.Play_STATE_LOADING_PLAYLIST;c.PlayVod_tokenResponse={value:'example',signature:'example'};
  c.Play_Headers=[];c.Main_vp9supported=false;c.PlayVod_loadDataRequest();
  c.Play_CheckConnection(3,2,()=>stats.drop++);
  c.document.hidden=true;c.PlayVod_Resume();
  assert.ok(stats.requests[1].aborted);stats.requests[1].respond('');assert.equal(stats.drop,0);
  const request=stats.requests[0];assert.ok(request.aborted);
  request.respond('#EXTM3U\n'+rendition('720p',1280,720));
  assert.equal(stats.videoPlay,0);assert.equal(c.Main_values.vodOffset,1800);
  c.document.hidden=false;c.navigator.onLine=false;c.PlayVod_Resume();
  const timer=c.Play_ResumeAfterOnlineId;assert.ok(stats.intervals.has(timer));
  c.PlayVod_PreshutdownStream(true);assert.ok(!stats.intervals.has(timer));
});
check('A thrown AVPlay play() after async preparation falls back once or ends in Native mode',()=>{
  for (const auto of [true,false]) {
    const {c,stats}=env();
    c.Play_PlayerMode=auto?c.Play_PLAYER_AUTO:c.Play_PLAYER_NATIVE;c.PlayVod_isOn=true;
    c.ChannelVod_DurationSeconds=3600;c.PlayVod_playingUrl='https://example.invalid/vod';
    c.Play_avplay.play=()=>{throw new Error('InvalidStateError');};
    c.PlayVod_onPlayer(true);stats.pendingReady[0]();stats.timers[0]();
    assert.equal(stats.videoPlay,auto?1:0);assert.equal(stats.terminal,auto?0:1);
  }
});
check('Native seek fallback to HLS preserves the requested target including From Start',()=>{
  for (const fromStart of [false,true]) {
    const {c,stats}=env();const saves=[];
    c.Main_SaveValues=()=>saves.push(c.Main_values.vodOffset);
    c.PlayVod_isOn=true;c.PlayVod_useHls=false;c.Play_PlayerMode=c.Play_PLAYER_AUTO;c.PlayClip_HasVOD=true;
    c.Main_values.ChannelVod_vodId='example';c.ChannelVod_DurationSeconds=3600;
    c.PlayVod_playingUrl='https://example.invalid/vod.m3u8';
    let listener;c.Play_avplay.setListener=l=>listener=l;
    c.PlayVod_onPlayer(true);stats.pendingReady[0]();listener.oncurrentplaytime(1200000);
    c.PlayVod_VodIds['#example']=1200;
    let fail;c.Play_avplay.seekTo=(ms,ok,error)=>{fail=error;};
    if (fromStart) c.PlayVod_JumpToStart();
    else { c.PlayVod_TimeToJump=1500; c.PlayVod_jump(); }
    if (fromStart) listener.onerror('PLAYER_ERROR_CONNECTION_FAILED');
    fail();
    if (!fromStart) listener.onerror('PLAYER_ERROR_CONNECTION_FAILED');
    assert.equal(stats.videoPlay,1);
    assert.equal(c.PlayVod_useHls,true);
    assert.equal(c.PlayVod_VodIds['#example'],1200);
    assert.equal(c.PlayVod_currentTime,1200000);
    assert.deepEqual(saves,[]);
    c.Play_avplay_hls_player.duration=3600;
    c.Play_avplay_hls_player.dispatch('loadedmetadata');
    const expected=fromStart?0:1500;
    assert.equal(c.Play_avplay_hls_player.currentTime,expected);
    c.Play_avplay_hls_player.dispatch('timeupdate');
    assert.equal(c.PlayVod_VodIds['#example'],1200);assert.deepEqual(saves,[]);
    c.Play_avplay_hls_player.dispatch('seeked');
    assert.equal(c.PlayVod_currentTime,expected*1000);
    assert.equal(c.PlayVod_VodIds['#example'],fromStart?undefined:1500);
    assert.deepEqual(saves,[expected]);
    assert.equal(c.Main_values.vodOffset,0);
    assert.equal(c.Chat_offset,expected);
  }
});
check('Native VOD from a clip preserves its offset with missing or stale duration',()=>{
  for (const duration of [0,1700]) {
    const valid=env();const seeks=[];let seekDone;
    valid.c.Play_PlayerMode=valid.c.Play_PLAYER_AUTO;valid.c.PlayVod_isOn=true;valid.c.PlayVod_useHls=false;
    valid.c.PlayVod_playingUrl='https://example.invalid/vod.m3u8';
    valid.c.Main_values.vodOffset=1800;valid.c.ChannelVod_DurationSeconds=duration;
    valid.c.Play_avplay.getDuration=()=>7200000;
    valid.c.Play_avplay.seekTo=(ms,ok)=>{seeks.push(ms);seekDone=ok;};
    valid.c.PlayVod_onPlayer(true);
    valid.stats.pendingReady[0]();
    assert.equal(valid.c.ChannelVod_DurationSeconds,7200);
    assert.deepEqual(seeks,[1800000]);
    seekDone();assert.equal(valid.stats.nativePlay,1);
  }

  const pastEnd=env();const invalidSeeks=[];
  pastEnd.c.Play_PlayerMode=pastEnd.c.Play_PLAYER_AUTO;pastEnd.c.PlayVod_isOn=true;pastEnd.c.PlayVod_useHls=false;
  pastEnd.c.PlayVod_playingUrl='https://example.invalid/vod.m3u8';
  pastEnd.c.Main_values.vodOffset=9000;pastEnd.c.ChannelVod_DurationSeconds=0;
  pastEnd.c.Play_avplay.getDuration=()=>3600000;
  pastEnd.c.Play_avplay.seekTo=ms=>invalidSeeks.push(ms);
  pastEnd.c.PlayVod_onPlayer(true);
  pastEnd.stats.pendingReady[0]();
  assert.deepEqual(invalidSeeks,[]);
  assert.equal(pastEnd.c.Main_values.vodOffset,0);
  assert.equal(pastEnd.stats.nativePlay,1);
});
check('VOD replay clears old resume history only after playback starts from the beginning',()=>{
  const hlsCase=env();const noop=()=>{};
  for (const name of ['PlayVod_SetStart','PlayVod_updateStreamerInfoValues','Main_replaceClassEmoji',
    'PlayClip_UpdateGameInfo','PlayClip_HideShowNext','Play_IconsResetFocus','Main_SaveValues','Main_handleKeyUp','Play_EndSet',
    'UserLiveFeed_Hide','Play_hideFollow','Chat_Clear','Play_ClearPlayer','Play_exitMain']) hlsCase.c[name]=noop;
  hlsCase.c.AddUser_UserIsSet=()=>false;hlsCase.c.Play_controls[hlsCase.c.Play_controlsChanelCont]={setLable:noop};
  Object.assign(hlsCase.c,{ChannelVod_DurationSeconds:3600,ChannelVod_title:'Test',ChannelVod_game:'',ChannelVod_createdAt:'',ChannelVod_views:0});
  hlsCase.c.Play_PlayerMode=hlsCase.c.Play_PLAYER_HLS;hlsCase.c.PlayVod_isOn=true;
  hlsCase.c.Main_values.ChannelVod_vodId='example';
  hlsCase.c.PlayVod_qualities=[{id:'720p',url:'https://example.invalid/vod.m3u8',band:'',codec:''}];
  hlsCase.c.PlayVod_qualitiesVodId='example';
  hlsCase.c.PlayVod_VodIds['#example']=1200;
  hlsCase.c.Play_Endcounter=0;hlsCase.c.Play_EndDialogPressed(2);
  assert.equal(hlsCase.c.PlayVod_VodIds['#example'],1200);
  hlsCase.c.Play_avplay_hls_player.dispatch('playing');
  assert.equal(hlsCase.c.PlayVod_VodIds['#example'],undefined);
  hlsCase.c.Play_avplay_hls_player.currentTime=20;hlsCase.c.Play_avplay_hls_player.dispatch('timeupdate');
  hlsCase.c.PlayVod_shutdownStream();
  assert.equal(hlsCase.c.PlayVod_VodIds['#example'],undefined);

  const nativeCase=env();
  for (const name of ['PlayVod_SetStart','PlayVod_updateStreamerInfoValues','Main_replaceClassEmoji',
    'PlayClip_UpdateGameInfo','PlayClip_HideShowNext','Play_IconsResetFocus','Main_SaveValues','Main_handleKeyUp','Play_EndSet',
    'UserLiveFeed_Hide','Play_hideFollow']) nativeCase.c[name]=noop;
  nativeCase.c.AddUser_UserIsSet=()=>false;nativeCase.c.Play_controls[nativeCase.c.Play_controlsChanelCont]={setLable:noop};
  Object.assign(nativeCase.c,{ChannelVod_DurationSeconds:3600,ChannelVod_title:'Test',ChannelVod_game:'',ChannelVod_createdAt:'',ChannelVod_views:0});
  nativeCase.c.Play_PlayerMode=nativeCase.c.Play_PLAYER_NATIVE;nativeCase.c.PlayVod_isOn=true;
  nativeCase.c.Main_values.ChannelVod_vodId='example';
  nativeCase.c.PlayVod_qualities=[{id:'720p',url:'https://example.invalid/vod.m3u8',band:'',codec:''}];
  nativeCase.c.PlayVod_qualitiesVodId='example';
  nativeCase.c.PlayVod_VodIds['#example']=1200;
  nativeCase.c.Play_avplay.getDuration=()=>3600000;
  nativeCase.c.Play_Endcounter=0;nativeCase.c.Play_EndDialogPressed(2);
  assert.equal(nativeCase.c.PlayVod_VodIds['#example'],1200);
  nativeCase.stats.pendingPrepare[0]();
  assert.equal(nativeCase.c.PlayVod_VodIds['#example'],1200);
  const retryTimer=nativeCase.stats.timers.at(-1);retryTimer();
  nativeCase.stats.pendingReady.at(-1)();
  assert.equal(nativeCase.c.PlayVod_VodIds['#example'],undefined);
});
const failed=results.filter(r=>r.status==='FAIL').length;
const report={kind:'offline mocked unit checks',project:path.basename(root),
  hlsVersion:realHls.version,total:results.length,passed:results.length-failed,failed,results};
for(const r of results)console.log(`${r.status}: ${r.name}\n  ${r.error||JSON.stringify(r.evidence)}`);
console.log(`\n${report.total} checks: ${report.passed} PASS, ${report.failed} FAIL.`);
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2)+'\n');
process.exitCode=failed?1:0;
