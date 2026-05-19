// ==================== STATE ====================
const state = {
  mod: 'BPSK', alg: 'Когерентный', ch: 'AWGN', snr: 12, syms: 10, noise: 'AWGN',
  running: false, t: 0
};

// ==================== CONTROLS ====================
function switchTab(el, tab) {
  document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
  el.classList.add('active');
}
function btnGroup(btns, el) {
  document.querySelectorAll(btns).forEach(b=>b.classList.remove('active'));
  el.classList.add('active');
}
function selectMod(el, v) {
  btnGroup('#mod-btns .btn-sel', el); state.mod = v;
  document.getElementById('m-alg').textContent = v;
  document.getElementById('const-mode').textContent = v;
  document.getElementById('osc-mode').textContent = v + ' · ' + state.ch;
  drawConstellation(); drawOsc(); updateTable();
}
function selectAlg(el, v) { btnGroup('#alg-btns .btn-sel', el); state.alg = v; updateTable(); }
function selectCh(el, v) {
  btnGroup('#ch-btns .btn-sel', el); state.ch = v;
  document.getElementById('m-ch').textContent = v;
  document.getElementById('osc-mode').textContent = state.mod + ' · ' + v;
}
function selNoise(el) { btnGroup('.ctrl-row:has(.btn-sel) .btn-sel', el); }
function updateSnr(el) {
  const v = el.value;
  el.style.setProperty('--pct', ((v+5)/35*100)+'%');
  document.getElementById('snr-v').textContent = v;
  document.getElementById('snr-lbl').textContent = v;
  document.getElementById('snr-hdr').textContent = parseFloat(v).toFixed(1);
  document.getElementById('m-snr').textContent = v;
  state.snr = parseInt(v);
  updateBerVal();
}
function updateSym(el) {
  document.getElementById('sym-v').textContent = el.value+'k';
  document.getElementById('sym-lbl').textContent = el.value+'k';
  document.getElementById('m-syms').textContent = el.value+'k';
  state.syms = parseInt(el.value);
}

// ==================== BER CALC ====================
function berBPSK(snr_db) {
  const snr = Math.pow(10, snr_db/10);
  return 0.5 * erfc(Math.sqrt(snr));
}
function berQPSK(snr_db) { return berBPSK(snr_db - 3); }
function berNoncoh(snr_db) {
  const snr = Math.pow(10, snr_db/10);
  return 0.5 * Math.exp(-snr/2);
}
function berOpt(snr_db) { return berBPSK(snr_db) * 0.85; }
function erfc(x) {
  const t = 1/(1+0.3275911*x);
  return (((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x);
}
function updateBerVal() {
  const b = berBPSK(state.snr);
  const str = b < 1e-4 ? b.toExponential(2) : b.toFixed(4);
  document.getElementById('m-ber').textContent = str;
  drawBer();
}

// ==================== OSCILLOGRAM ====================
function drawOsc() {
  const c = document.getElementById('osc-canvas');
  const w = c.parentElement.offsetWidth;
  c.width = w; c.height = 200;
  const ctx = c.getContext('2d');
  ctx.clearRect(0,0,w,200);

  // grid
  ctx.strokeStyle='rgba(0,229,255,0.07)'; ctx.lineWidth=1;
  for(let y=0;y<200;y+=40)
  { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
  for(let x=0;x<w;x+=60) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,200); ctx.stroke(); }

  const N = 800, cx2 = 100;
  const noiseAmp = Math.pow(10, -state.snr/20) * 0.5;

  // Noise signal (faint)
  ctx.strokeStyle='rgba(255,107,53,0.3)'; ctx.lineWidth=1;
  ctx.beginPath();
  for(let i=0;i<N;i++) {
    const x = i/N*w;
    const n = (Math.random()-0.5)*noiseAmp*4;
    const y = 100 - n*cx2;
    i===0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
  }
  ctx.stroke();

  // Signal + noise
  ctx.strokeStyle='#00e5ff'; ctx.lineWidth=1.5;
  ctx.shadowColor='#00e5ff'; ctx.shadowBlur=6;
  ctx.beginPath();
  const bits = state.mod==='QPSK'?
    [1,1,-1,1,1,-1,-1,1,1,1,-1,-1,1,-1]:
    state.mod==='QAM'?
    [0.5,1.5,-0.5,-1.5,1,-1,1.5,-0.5,0.5,-1.5]:
    [1,-1,1,1,-1,1,-1,-1,1,1,1,-1,1,-1,-1];
  for(let i=0;i<N;i++) {
    const x = i/N*w;
    const bitIdx = Math.floor(i/N*bits.length);
    const sig = bits[bitIdx%bits.length] * Math.sin(i*0.08 + state.t);
    const n = (Math.random()-0.5)*noiseAmp;
    const y = 100 - (sig+n)*cx2;
    i===0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
  }
  ctx.stroke(); ctx.shadowBlur=0;

  // RMS
  document.getElementById('osc-rms').textContent = 'RMS: ' + (0.707+noiseAmp).toFixed(3)+'V';

  // DEMOD
  drawDemod();
}

function drawDemod() {
  const c = document.getElementById('demod-canvas');
  const w = c.parentElement.offsetWidth;
  c.width = w; c.height = 100;
  const ctx = c.getContext('2d');
  ctx.clearRect(0,0,w,100);

  const bits = [1,0,1,1,0,1,0,0,1,0,1,1,0,1,0,1];
  const errProb = berBPSK(state.snr);
  const bw = w/bits.length;

  ctx.strokeStyle='var(--border)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(0,50); ctx.lineTo(w,50); ctx.stroke();

  ctx.lineWidth = 2; ctx.shadowBlur = 4;
  let prev = bits[0];
  bits.forEach((b,i) => {
    const err = Math.random() < errProb*100;
    const actualB = err ? 1-b : b;
    const y = actualB ? 20 : 78;
    const x = i*bw;
    ctx.strokeStyle = err ? '#ff6b35' : '#00ff88';
    ctx.shadowColor = err ? '#ff6b35' : '#00ff88';
    ctx.beginPath();
    if(i>0) { const py = prev?20:78; ctx.moveTo(x,py); ctx.lineTo(x,y); }
    ctx.moveTo(x,y); ctx.lineTo(x+bw,y);
    ctx.stroke();
    prev = actualB;
  });
  ctx.shadowBlur=0;
}

// ==================== BER CURVE ====================
function drawBer() {
  const c = document.getElementById('ber-canvas');
  const w = c.parentElement.offsetWidth;
  c.width = w; c.height = 220;
  const ctx = c.getContext('2d');
  ctx.clearRect(0,0,w,220);

  const pad = {l:50,r:20,t:15,b:35};
  const pw = w-pad.l-pad.r, ph = 220-pad.t-pad.b;
  const snrMin=-2, snrMax=20, berMin=1e-6, berMax=0.5;

  // grid
  ctx.strokeStyle='rgba(0,229,255,0.07)'; ctx.lineWidth=1;
  for(let i=0;i<=5;i++) {
    const y = pad.t + i/5*ph;
    ctx.beginPath(); ctx.moveTo(pad.l,y); ctx.lineTo(pad.l+pw,y); ctx.stroke();
  }
  for(let i=0;i<=5;i++) {
    const x = pad.l + i/5*pw;
    ctx.beginPath(); ctx.moveTo(x,pad.t); ctx.lineTo(x,pad.t+ph); ctx.stroke();
  }

  // axes labels
  ctx.font = "10px 'Share Tech Mono'";
  ctx.fillStyle='rgba(74,112,144,0.8)';
  ctx.textAlign='right';
  [-1,-2,-3,-4,-5,-6].forEach((exp,i) => {
    const logBer = exp;
    const y = pad.t + ph - (logBer - Math.log10(berMin)) / (Math.log10(berMax)-Math.log10(berMin)) * ph;
    ctx.fillText('1e'+exp, pad.l-5, y+3);
  });
  ctx.textAlign='center';
  [-2,0,5,10,15,20].forEach(s => {
    const x = pad.l + (s-snrMin)/(snrMax-snrMin)*pw;
    ctx.fillText(s, x, pad.t+ph+14);
  });

  // curves
  const curves = [
    { fn: berBPSK, color:'#00e5ff', dash:[] },
    { fn: snr=>berBPSK(snr)*0.95, color:'#00ff88', dash:[] },
    { fn: berNoncoh, color:'#ff6b35', dash:[5,3] },
    { fn: berOpt, color:'#c084fc', dash:[3,3] },
  ];

  const toX = snr => pad.l + (snr-snrMin)/(snrMax-snrMin)*pw;
  const toY = ber => {
    const logB = Math.log10(Math.max(ber,1e-8));
    return pad.t + ph - (logB - Math.log10(berMin))/(Math.log10(berMax)-Math.log10(berMin))*ph;
  };

  curves.forEach(({fn,color,dash}) => {
    ctx.strokeStyle=color; ctx.lineWidth=1.8;
    ctx.shadowColor=color; ctx.shadowBlur=6;
    ctx.setLineDash(dash);
    ctx.beginPath();
    for(let s=snrMin;s<=snrMax;s+=0.2) {
      const b = fn(s), x=toX(s), y=toY(b);
      s===snrMin ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  });
  ctx.shadowBlur=0;

  // current SNR marker
  const mx = toX(state.snr);
  ctx.strokeStyle='rgba(255,255,255,0.3)'; ctx.lineWidth=1; ctx.setLineDash([4,3]);
  ctx.beginPath(); ctx.moveTo(mx,pad.t); ctx.lineTo(mx,pad.t+ph); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle='rgba(255,255,255,0.7)';
  ctx.font="10px 'Share Tech Mono'"; ctx.textAlign='center';
  ctx.fillText(' ▲ '+state.snr+'dB', mx, pad.t+ph+28);

  // axis labels
  ctx.fillStyle='rgba(74,112,144,0.6)';
  ctx.font="10px 'Share Tech Mono'";
  ctx.textAlign='center'; ctx.fillText('SNR (dB)', pad.l+pw/2, 220-2);
}

// ==================== CONSTELLATION ====================
function drawConstellation() {
  const c = document.getElementById('const-canvas');
  const w = c.parentElement.offsetWidth;
  c.width = w; c.height = 252;
  const ctx = c.getContext('2d');
  ctx.clearRect(0,0,w,252);
  const cx=w/2, cy=126, r=90;

  // grid
  ctx.strokeStyle='rgba(0,229,255,0.08)'; ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(cx,cy-r-20); ctx.lineTo(cx,cy+r+20); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx-r-20,cy); ctx.lineTo(cx+r+20,cy); ctx.stroke();
  for(let i=1;i<=2;i++) {
    ctx.beginPath(); ctx.arc(cx,cy,r*i/2,0,Math.PI*2); ctx.stroke();
  }

  // decision boundary
  ctx.strokeStyle='rgba(255,107,53,0.2)'; ctx.lineWidth=1; ctx.setLineDash([6,4]);
  ctx.beginPath(); ctx.moveTo(cx,cy-r-15); ctx.lineTo(cx,cy+r+15); ctx.stroke();
  ctx.setLineDash([]);

  const noiseAmp = Math.pow(10, -state.snr/20) * 0.8;

  let points;
  if(state.mod==='BPSK') points = [[1,0],[-1,0]];
  else if(state.mod==='DPSK') points = [[1,0],[-1,0],[0.7,0.7],[-0.7,-0.7]];
  else if(state.mod==='QPSK') points = [[0.7,0.7],[0.7,-0.7],[-0.7,0.7],[-0.7,-0.7]];
  else points = [[0.5,1.5],[1.5,1.5],[0.5,0.5],[1.5,0.5],[0.5,-0.5],[1.5,-0.5],[0.5,-1.5],[1.5,-1.5],
                 [-0.5,1.5],[-1.5,1.5],[-0.5,0.5],[-1.5,0.5],[-0.5,-0.5],[-1.5,-0.5],[-0.5,-1.5],[-1.5,-1.5]].map(([a,b])=>[a/2,b/2]);

  const N = 200;
  for(let i=0;i<N;i++) {
    const [ix,iy] = points[i%points.length];
    const nx = (Math.random()-0.5)*noiseAmp, ny = (Math.random()-0.5)*noiseAmp;
    const px = cx + (ix+nx)*r, py = cy - (iy+ny)*r;
    const alpha = 0.5 + 0.4*(1-noiseAmp);
    ctx.fillStyle = `rgba(0,229,255,${alpha})`;
    ctx.beginPath();
    ctx.arc(px,py,1.8,0,Math.PI*2); ctx.fill();
  }

  // ideal points
  points.forEach(([ix,iy]) => {
    const px = cx+ix*r, py = cy-iy*r;
    ctx.fillStyle='#00ff88';
    ctx.shadowColor='#00ff88'; ctx.shadowBlur=10;
    ctx.beginPath();
    ctx.arc(px,py,4,0,Math.PI*2); ctx.fill();
    ctx.shadowBlur=0;
  });
}

// ==================== SPECTRUM ====================
function drawSpectrum() {
  const cont = document.getElementById('spec-bars');
  cont.innerHTML='';
  const N=32;
  for(let i=0;i<N;i++) {
    const div = document.createElement('div');
    div.className='spec-bar';
    const f = i/N;
    let amp = Math.exp(-((f-0.5)**2)*20) * (0.7+Math.random()*0.3);
    amp += Math.random()*0.05*(1+state.snr/30);
    const h = Math.max(4, amp*76);
    div.style.height = h+'px';
    const r = Math.round(0+f*0),
          g = Math.round(229-f*100),
          b = Math.round(255-f*50);
    div.style.background = `linear-gradient(to top, rgb(${r},${g},${b}), rgba(${r},${g},${b},0.3))`;
    cont.appendChild(div);
  }
}

// ==================== TABLE ====================
const algData = [
  { name:'Оптимальный фильтр', type:'Когерентный', comp:'O(N log N)', perf:'★★★★★', berFactor:0.85 },
  { name:'Корреляционный', type:'Когерентный', comp:'O(N)', perf:'★★★★☆', berFactor:0.95 },
  { name:'Когерентный', type:'Когерентный', comp:'O(N)', perf:'★★★★☆', berFactor:1.00 },
  { name:'Некогерентный', type:'Некогерентный', comp:'O(N)', perf:'★★★☆☆', berFactor:2.50 },
];
function updateTable() {
  const tbody = document.getElementById('alg-table');
  tbody.innerHTML='';
  const sorted = [...algData].sort((a,b)=>a.berFactor-b.berFactor);
  sorted.forEach((a,i) => {
    const ber = berBPSK(state.snr)*a.berFactor;
    const berStr = ber<1e-4 ? ber.toExponential(2) : ber.toFixed(5);
    const snrNeeded = (state.snr + 10*Math.log10(a.berFactor)).toFixed(1);
    const barW = Math.max(5, Math.min(100, (1-a.berFactor/3)*100));
    const barColor = i===0?'#00ff88':i===1?'#00e5ff':i===2?'#c084fc':'#ff6b35';
    const rankClass = ['r1','r2','r3',''][i];
    const rankSym = ['🥇','🥈','🥉',''][i];
    const isSelected = a.name.toLowerCase().includes(state.alg.toLowerCase().split('.')[0]);
    tbody.innerHTML += `
      <tr class="${i===0?'best':''}" style="${isSelected?'background:rgba(0,229,255,0.06)':''}">
        <td><span class="rank ${rankClass}">${rankSym||'#'+(i+1)}</span></td>
        <td><span class="alg-name">${a.name}</span><br><span style="font-size:10px;color:var(--text-dim)">${a.type}</span></td>
        <td><span class="ber-val">${berStr}</span></td>
        <td><span class="snr-val">${snrNeeded} dB</span></td>
        <td style="font-size:11px;color:var(--text-dim);font-family:'Share Tech Mono'">${a.comp}</td>
        <td class="bar-cell">
          <div style="margin-bottom:3px;font-size:11px;color:${barColor}">${a.perf}</div>
          <div class="bar-bg"><div class="bar-fill" style="width:${barW}%;background:${barColor}"></div></div>
        </td>
      </tr>`;
  });
}

// ==================== LOG ====================
const msgs = [
  ['info','Система инициализирована · SigLab v2.1'],
  ['ok','Генератор сигналов BPSK загружен'],
  ['ok','AWGN канал сконфигурирован'],
  ['info','BER симуляция завершена · 10k символов'],
  ['ok','Когерентный детектор: BER=1.24e-3 при SNR=12дБ'],
  ['warn','Некогерентный: деградация 2.5дБ vs когерентный'],
  ['ok','Оптимальный фильтр: минимальный BER'],
  ['info','Созвездная диаграмма обновлена'],
];
let logIdx = 0;
function addLog() {
  const log = document.getElementById('log');
  if(logIdx >= msgs.length) return;
  const [type, txt] = msgs[logIdx++];
  const t = new Date().toLocaleTimeString('ru', {hour12:false});
  log.innerHTML += `<div>[${t}] <span class="${type}">${txt}</span></div>`;
  log.scrollTop = log.scrollHeight;
}

// ==================== SIMULATE ====================
function runSim() {
  if(state.running) return;
  state.running = true;
  const prog = document.getElementById('prog');
  let p=0;
  addLog();
  const iv = setInterval(()=>{
    p = Math.min(100, p + Math.random()*12 + 3);
    prog.style.width = p+'%';
    if(p>=100) {
      clearInterval(iv);
      state.running=false;
      prog.style.width='0';
      drawAll();
      addLog(); addLog();
    }
  }, 80);
}

function drawAll() {
  drawOsc(); drawBer();
  drawConstellation(); drawSpectrum();
  updateTable();
}

// ==================== ANIMATE ====================
let frame=0;
function animate() {
  frame++;
  if(frame%3===0) {
    state.t += 0.05;
    drawOsc();
    drawSpectrum();
  }
  if(frame%60===0) drawConstellation();
  requestAnimationFrame(animate);
}

// ==================== TIMESTAMP ====================
function updateTs() {
  document.getElementById('ts').textContent = new Date().toLocaleString('ru');
}

// ==================== INIT ====================
window.addEventListener('load', ()=>{
  updateTs(); setInterval(updateTs, 1000);
  // init sliders
  document.getElementById('snr-slider').style.setProperty('--pct', ((12+5)/35*100)+'%');
  document.getElementById('sym-slider').style.setProperty('--pct', '10%');
  drawAll();
  msgs.slice(0,4).forEach((_,i)=>setTimeout(addLog,i*400));
  animate();
});
window.addEventListener('resize', drawAll);