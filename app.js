import { firebaseConfig } from './firebase-config.js';
const $ = id => document.getElementById(id);
const ROWS=6,COLS=7;let mode='local',board=[],turn='red',scores={red:0,gold:0},names={red:'Andrew',gold:'Lisa'},winner=null,winningCells=[],roomId=null,myColor=null,roomData=null,db=null,auth=null,unsubscribe=null,onlineReady=false,processing=false;

// Gentle synthesized sounds; no external audio files or services required.
const Sound = (() => {
  let context = null;
  let enabled = localStorage.getItem('four-together-sound') !== 'off';
  const Ctx = window.AudioContext || window.webkitAudioContext;
  function unlock() {
    if (!enabled || !Ctx) return;
    try { context ||= new Ctx(); if (context.state === 'suspended') context.resume().catch(() => {}); } catch (_) {}
  }
  function note(freq, delay=0, duration=.12, type='sine', volume=.065, endFreq=null) {
    if (!enabled || !context || context.state !== 'running') return;
    const start=context.currentTime+delay, osc=context.createOscillator(), gain=context.createGain();
    osc.type=type;osc.frequency.setValueAtTime(freq,start);
    if(endFreq)osc.frequency.exponentialRampToValueAtTime(Math.max(30,endFreq),start+duration);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    osc.connect(gain);gain.connect(context.destination);osc.start(start);osc.stop(start+duration+.02);
  }
  function drop(row) { unlock(); note(260-row*18,0,.095,'triangle',.075,115-row*6);note(125-row*5,.045,.10,'sine',.035); }
  function turn() { unlock(); note(520,0,.07,'sine',.025);note(660,.085,.09,'sine',.025); }
  // A playful chorus of layered, pitch-bending cartoon horse whinnies.
  // Generated locally with Web Audio: no external sound file or network request.
  function whinny(delay, base, length, loudness) {
    if (!enabled || !context || context.state !== 'running') return;
    const start = context.currentTime + delay;
    const master = context.createGain();
    master.gain.setValueAtTime(.0001, start);
    master.gain.linearRampToValueAtTime(loudness, start + .09);
    master.gain.setValueAtTime(loudness, start + length * .55);
    master.gain.exponentialRampToValueAtTime(.0001, start + length);
    master.connect(context.destination);
    for (let h = 1; h <= 4; h++) {
      const osc = context.createOscillator();
      const voice = context.createGain();
      osc.type = h === 1 ? 'sawtooth' : 'sine';
      voice.gain.value = [0,.42,.17,.10,.05][h];
      const f = base * h;
      osc.frequency.setValueAtTime(f * .78, start);
      osc.frequency.exponentialRampToValueAtTime(f * 1.65, start + length * .22);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, start + length * .48);
      osc.frequency.exponentialRampToValueAtTime(f * .72, start + length);
      const vibrato = context.createOscillator();
      const vibratoDepth = context.createGain();
      vibrato.frequency.value = 8 + h * .7;
      vibratoDepth.gain.value = f * .035;
      vibrato.connect(vibratoDepth);
      vibratoDepth.connect(osc.frequency);
      osc.connect(voice); voice.connect(master);
      osc.start(start); vibrato.start(start);
      osc.stop(start + length + .02); vibrato.stop(start + length + .02);
      osc.onended = () => { osc.disconnect(); voice.disconnect(); vibrato.disconnect(); vibratoDepth.disconnect(); };
    }
    // A little breathy snort at the end.
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * .16), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
    const noise = context.createBufferSource(); noise.buffer = buffer;
    const filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 850;
    const breath = context.createGain(); breath.gain.value = loudness * .28;
    noise.connect(filter); filter.connect(breath); breath.connect(context.destination);
    noise.start(start + length * .75);
    noise.onended = () => { noise.disconnect(); filter.disconnect(); breath.disconnect(); master.disconnect(); };
  }
  function win() {
    unlock();
    // Three overlapping horses, slightly different pitches and entrances.
    whinny(0, 285, 1.08, .16);
    whinny(.24, 360, 1.20, .13);
    whinny(.53, 245, 1.35, .15);
  }
  function draw() { unlock();[390,330,260].forEach((f,i)=>note(f,i*.12,.19,'triangle',.04)); }
  function reset() { unlock();note(280,0,.11,'sine',.035,520);note(420,.09,.13,'sine',.035,700); }
  function toggle() { enabled=!enabled;localStorage.setItem('four-together-sound',enabled?'on':'off');if(enabled){unlock();note(660,0,.10);}update(); }
  function update() { const btn=document.getElementById('sound-toggle');if(btn){btn.textContent=enabled?'🔊 Sound on':'🔇 Sound off';btn.setAttribute('aria-pressed',String(enabled));btn.title=enabled?'Mute game sounds':'Enable game sounds';} }
  return {unlock,drop,turn,win,draw,reset,toggle,update};
})();
document.addEventListener('pointerdown',()=>Sound.unlock(),{passive:true});
document.addEventListener('keydown',()=>Sound.unlock());

const blank=()=>Array.from({length:ROWS},()=>Array(COLS).fill(null));
const escapeName=s=>String(s||'').trim().slice(0,22)||'Player';
function initBoard(){board=blank();turn='red';winner=null;winningCells=[];render()}
function checkWin(b,r,c,color){for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){let cells=[[r,c]];for(const dir of [-1,1]){let rr=r+dr*dir,cc=c+dc*dir;while(rr>=0&&rr<ROWS&&cc>=0&&cc<COLS&&b[rr][cc]===color){cells.push([rr,cc]);rr+=dr*dir;cc+=dc*dir}}if(cells.length>=4)return cells}return []}
function move(b,col,color){if(col<0||col>=COLS)return null;let next=b.map(row=>[...row]);for(let r=ROWS-1;r>=0;r--){if(next[r][col]===null){next[r][col]=color;const line=checkWin(next,r,col,color);return {board:next,win:line.length>0,line,draw:next[0].every(x=>x!==null)}}}return null}
function render(){const root=$('board');root.innerHTML='';for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){const cell=document.createElement('button');cell.className='cell'+(board[r][c]?' '+board[r][c]:'')+(winningCells.some(([rr,cc])=>rr===r&&cc===c)?' winning':'');cell.setAttribute('aria-label',`Column ${c+1}, row ${r+1}${board[r][c]?', '+board[r][c]:''}`);cell.title=`Drop in column ${c+1}`;cell.onclick=()=>play(c);root.append(cell)}const canPlay=winner===null&&(mode==='local'||(myColor===turn&&roomData?.players?.red&&roomData?.players?.gold));root.classList.toggle('locked',!canPlay);$('red-name').textContent=names.red;$('gold-name').textContent=names.gold;$('red-score').textContent=scores.red;$('gold-score').textContent=scores.gold;let status=winner==='draw'?"It's a draw!":winner?`${names[winner]} wins!`:mode==='online'&&!roomData?.players?.gold?'Waiting for player two…':`${names[turn]}'s turn${mode==='online'?(turn===myColor?' — you’re up!':' — waiting…'):''}`;$('status').textContent=status;$('hint').textContent=mode==='online'?'Share the room code to play together on separate devices.':'Tap any column to drop a piece.';$('new-round').disabled=mode==='online'&&(!roomData?.players?.gold||processing);$('reset-scores').disabled=mode==='online'&&processing}
function showGame(){ $('setup').classList.add('hidden');$('game').classList.remove('hidden');$('room-info').classList.toggle('hidden',mode!=='online');$('room-display').textContent=roomId||'';render() }
function showSetup(){if(unsubscribe){unsubscribe();unsubscribe=null}roomId=null;roomData=null;myColor=null;$('game').classList.add('hidden');$('setup').classList.remove('hidden')}
function localStart(){mode='local';names={red:escapeName($('local-red').value),gold:escapeName($('local-gold').value)};scores={red:0,gold:0};initBoard();showGame()}
async function play(col){if(winner||processing)return;if(mode==='local'){const result=move(board,col,turn);if(!result)return;board=result.board;Sound.drop(result.board.findIndex(row=>row[col]!==null));if(result.win){winner=turn;winningCells=result.line;scores[turn]++;Sound.win()}else if(result.draw){winner='draw';Sound.draw()}else {turn=turn==='red'?'gold':'red';Sound.turn()}render();return}if(!roomId||turn!==myColor||!roomData?.players?.gold)return;processing=true;try{const {runTransaction,ref}=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js');await runTransaction(ref(db,`rooms/${roomId}`),room=>{if(!room||room.turn!==myColor||room.winner||!room.players?.gold)return;const b=normalizeBoard(room.board);const res=move(b,col,myColor);if(!res)return;room.board=res.board;room.moveCount=(room.moveCount||0)+1;if(res.win){room.winner=myColor;room.scores[myColor]=(room.scores[myColor]||0)+1;room.winningCells=res.line}else if(res.draw){room.winner='draw'}else room.turn=myColor==='red'?'gold':'red';return room},{applyLocally:false})}catch(e){message('Move failed: '+e.message)}finally{processing=false;render()}}
function normalizeBoard(raw){return Array.from({length:ROWS},(_,r)=>Array.from({length:COLS},(_,c)=>raw?.[r]?.[c]||null))}
function message(s){$('setup-message').textContent=s}
async function connect(){if(onlineReady)return true;if(!firebaseConfig.apiKey||!firebaseConfig.databaseURL){$('online-unconfigured').classList.remove('hidden');message('Configure Firebase to enable online play.');return false}try{const [{initializeApp},{getAuth,signInAnonymously},{getDatabase}]=await Promise.all([import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js')]);const app=initializeApp(firebaseConfig);auth=getAuth(app);await signInAnonymously(auth);db=getDatabase(app);onlineReady=true;return true}catch(e){message('Could not connect: '+e.message);return false}}
function randomCode(){const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let out='';const bytes=new Uint8Array(6);crypto.getRandomValues(bytes);for(const n of bytes)out+=chars[n%chars.length];return out}
async function createRoom(){message('');if(!await connect())return;const {ref,runTransaction}=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js');const name=escapeName($('online-name').value);for(let tries=0;tries<5;tries++){const code=randomCode();try{const result=await runTransaction(ref(db,`rooms/${code}`),current=>current===null?{createdAt:Date.now(),owner:auth.currentUser.uid,players:{red:{uid:auth.currentUser.uid,name}},board:blank(),turn:'red',scores:{red:0,gold:0},moveCount:0,winner:null,winningCells:[]}:undefined,{applyLocally:false});if(result.committed){startOnline(code,'red');return}}catch(e){message('Could not create room: '+e.message);return}}message('Could not find an unused room code. Try again.')}
async function joinRoom(){
  message('');
  if(!await connect())return;
  const code=$('room-code').value.trim().toUpperCase();
  if(!/^[A-HJ-NP-Z2-9]{6}$/.test(code)){message('Enter a valid six-character room code.');return}
  const {ref,get,runTransaction}=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js');
  const uid=auth.currentUser.uid;
  try{
    const roomRef=ref(db,`rooms/${code}`);
    const existing=(await get(roomRef)).val();
    if(!existing){message('Room not found. Check the code.');return}
    if(existing.players?.red?.uid===uid){await startOnline(code,'red');return}
    if(existing.players?.gold?.uid===uid){await startOnline(code,'gold');return}
    if(existing.players?.gold){message('This room already has two players.');return}
    // Claim only the vacant gold slot atomically. A transaction on the entire
    // room can commit an unchanged value and misleadingly report "room full".
    const goldRef=ref(db,`rooms/${code}/players/gold`);
    const result=await runTransaction(goldRef,current=>current===null?{uid,name:escapeName($('online-name').value)}:undefined,{applyLocally:false});
    if(!result.committed){message('Someone joined first. Please try another room.');return}
    const confirmed=(await get(goldRef)).val();
    if(confirmed?.uid!==uid){message('Could not confirm your seat. Please try again.');return}
    await startOnline(code,'gold');
  }catch(e){message('Could not join room: '+e.message)}
}
async function startOnline(code,color){mode='online';roomId=code;myColor=color;const {ref,onValue}=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js');unsubscribe=onValue(ref(db,`rooms/${code}`),snapshot=>{const data=snapshot.val();if(!data){$('status').textContent='This room is no longer available.';return}const previous=roomData;
    const nextBoard=normalizeBoard(data.board);
    if(previous){
      const previousBoard=normalizeBoard(previous.board);
      const newPieces=[];
      for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(!previousBoard[r][c]&&nextBoard[r][c])newPieces.push(r);
      if(newPieces.length===1){
        Sound.drop(newPieces[0]);
        if(!previous.winner&&data.winner){if(data.winner==='draw')Sound.draw();else Sound.win()}
        else if(!data.winner)Sound.turn();
      } else if((previous.moveCount||0)>0&&(data.moveCount||0)===0)Sound.reset();
    }
    roomData=data;board=nextBoard;turn=data.turn||'red';scores={red:data.scores?.red||0,gold:data.scores?.gold||0};names={red:data.players?.red?.name||'Andrew',gold:data.players?.gold?.name||'Waiting…'};winner=data.winner||null;winningCells=data.winningCells||[];render()},e=>{$('status').textContent='Connection error: '+e.message});showGame()}
async function onlineReset(resetScores){if(processing||!roomId)return;processing=true;try{const {ref,runTransaction}=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js');await runTransaction(ref(db,`rooms/${roomId}`),room=>{if(!room||!room.players?.gold)return;room.board=blank();room.turn='red';room.winner=null;room.winningCells=[];room.moveCount=0;if(resetScores)room.scores={red:0,gold:0};return room},{applyLocally:false})}catch(e){$('status').textContent='Could not reset: '+e.message}finally{processing=false;render()}}
document.querySelectorAll('.tab').forEach(tab=>tab.onclick=()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===tab));$('local-setup').classList.toggle('hidden',tab.dataset.mode!=='local');$('online-setup').classList.toggle('hidden',tab.dataset.mode!=='online')});$('start-local').onclick=localStart;$('create-room').onclick=createRoom;$('join-room').onclick=joinRoom;$('back').onclick=showSetup;$('new-round').onclick=()=>{if(mode==='online')onlineReset(false);else {initBoard();Sound.reset()}};$('reset-scores').onclick=()=>{if(mode==='online')onlineReset(true);else{scores={red:0,gold:0};initBoard();Sound.reset()}};$('copy-room').onclick=async()=>{const invite=`Let's play Connect Four! Open ${location.href.split('?')[0]} and join room ${roomId}`;try{await navigator.clipboard.writeText(invite);$('copy-room').textContent='Copied!';setTimeout(()=>$('copy-room').textContent='Copy invite',1800)}catch{window.prompt('Copy this invite:',invite)}};initBoard();

$('sound-toggle').onclick=Sound.toggle;Sound.update();
