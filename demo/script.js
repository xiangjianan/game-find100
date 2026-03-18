const board = document.getElementById('board');
const nextNumEl = document.getElementById('next-num');
const restartBtn = document.getElementById('restart');
const overlay = document.getElementById('overlay');
const overlayRestart = document.getElementById('overlay-restart');
const scoreNumEl = document.getElementById('score-num');
const timerNumEl = document.getElementById('timer-num');

let total = 100;
let next = 1;
let shapes = [];
let score = 0;
let timerInterval = null;
let startTime = null;
let elapsed = 0; // ms

function rand(min, max){ return Math.random()*(max-min)+min }

// Generate a tiled grid of cols x rows that exactly fills the viewBox,
// but jitter interior grid points so each tile is an irregular quad.
function generateShapes(n){
  // Start with large rectangle and iteratively cut it with straight segments.
  const w = 1000, h = 700;
  const rect = [[0,0],[w,0],[w,h],[0,h]];
  const regions = [rect];

  function area(poly){
    let a=0; for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      a += (poly[j][0]*poly[i][1] - poly[i][0]*poly[j][1]);
    }
    return Math.abs(a)/2;
  }

  function bbox(poly){
    let minx=Infinity, miny=Infinity, maxx=-Infinity, maxy=-Infinity;
    for(const p of poly){ if(p[0]<minx) minx=p[0]; if(p[0]>maxx) maxx=p[0]; if(p[1]<miny) miny=p[1]; if(p[1]>maxy) maxy=p[1]; }
    return [maxx-minx, maxy-miny];
  }

  function minEdgeLen(poly){
    let m = Infinity;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const dx = poly[i][0]-poly[j][0];
      const dy = poly[i][1]-poly[j][1];
      const l = Math.hypot(dx,dy);
      if(l < m) m = l;
    }
    return m === Infinity ? 0 : m;
  }

  function splitPoly(poly){
    const n = poly.length;
    if(n < 3) return null;
    // pick two non-adjacent edges
    let tries = 0;
    while(tries++ < 40){
      const e1 = Math.floor(rand(0,n));
      let e2 = Math.floor(rand(0,n));
      if(e2 === e1) continue;
      // edges adjacent if indices equal or next/prev
      const diff = Math.abs(e1 - e2);
      if(diff === 1 || diff === n-1) continue;

      // pick points along edges (avoid endpoints)
      const a1 = poly[e1];
      const b1 = poly[(e1+1)%n];
      const a2 = poly[e2];
      const b2 = poly[(e2+1)%n];
      const t1 = rand(0.2,0.8);
      const t2 = rand(0.2,0.8);
      const p1 = [a1[0] + (b1[0]-a1[0])*t1, a1[1] + (b1[1]-a1[1])*t1];
      const p2 = [a2[0] + (b2[0]-a2[0])*t2, a2[1] + (b2[1]-a2[1])*t2];

      // build two polygons by traversing between p1 and p2
      // ensure ordering: find indices i1=(e1+1)%n insertion after a1, i2=(e2+1)%n
      const i1 = (e1+1)%n;
      const i2 = (e2+1)%n;

      // traverse from p1 -> p2
      const polyA = [p1];
      let k = i1;
      while(true){
        const v = poly[k% n];
        polyA.push(v);
        if((k% n) === e2) break;
        k++;
      }
      polyA.push(p2);

      // traverse from p2 -> p1
      const polyB = [p2];
      k = i2;
      while(true){
        const v = poly[k% n];
        polyB.push(v);
        if((k% n) === e1) break;
        k++;
      }
      polyB.push(p1);

      // validate areas and shape quality to avoid very thin slivers
      const aA = area(polyA); const aB = area(polyB);
      if(aA < 1 || aB < 1) continue; // too small, try again

      // bounding box aspect ratio check
      const [wA,hA] = bbox(polyA); const [wB,hB] = bbox(polyB);
      const arA = Math.max(wA/hA || 0, hA/wA || 0);
      const arB = Math.max(wB/hB || 0, hB/wB || 0);
      // reject if aspect ratio too large (very elongated)
      if(arA > 6 || arB > 6) continue;

      // ensure minimum edge length relative to region size (avoid tiny spikes)
      const minA = minEdgeLen(polyA); const minB = minEdgeLen(polyB);
      const thresholdA = Math.min(12, Math.sqrt(aA)*0.08 + 1);
      const thresholdB = Math.min(12, Math.sqrt(aB)*0.08 + 1);
      if(minA < thresholdA || minB < thresholdB) continue;

      return [polyA, polyB];
    }
    return null;
  }

  // repeatedly split the largest region until we have n regions
  while(regions.length < n){
    // pick region to split (largest area)
    regions.sort((a,b)=> area(b) - area(a));
    const target = regions[0];
    const res = splitPoly(target);
    if(!res){
      // fallback: try any other region
      let ok=false;
      for(let i=1;i<regions.length;i++){
        const out = splitPoly(regions[i]);
        if(out){ regions.splice(i,1); regions.push(out[0], out[1]); ok=true; break; }
      }
      if(!ok) break; // cannot split further
    } else {
      // replace target with two pieces
      regions.shift();
      regions.push(res[0], res[1]);
    }
    // safety cap
    if(regions.length > n*3) break;
  }

  // if we ended up with fewer than n regions, attempt splitting random regions until reach n
  let safety = 0;
  while(regions.length < n && safety++ < 1000){
    const i = Math.floor(rand(0, regions.length));
    const out = splitPoly(regions[i]);
    if(out){ regions.splice(i,1); regions.push(out[0], out[1]); }
  }

  // finalize output
  return regions.slice(0,n).map((pts,i)=>({id:i+1, pts}));
}

function shuffleArray(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]] } }

function drawBoard(n){
  board.innerHTML = '';
  shapes = generateShapes(n);

  const order = Array.from({length:n}, (_,i)=>i+1);
  shuffleArray(order);
  shapes.forEach((s,i)=> s.display = order[i]);

  shapes.forEach(s=>{
    const g = document.createElementNS('http://www.w3.org/2000/svg','g');
    g.classList.add('group');
    g.dataset.id = s.id;
    g.dataset.display = s.display;

    const poly = document.createElementNS('http://www.w3.org/2000/svg','polygon');
    poly.classList.add('shape');
    poly.setAttribute('points', s.pts.map(p=>p.join(',')).join(' '));

    const centroid = getCentroid(s.pts);
    const text = document.createElementNS('http://www.w3.org/2000/svg','text');
    text.classList.add('label');
    text.setAttribute('x', centroid[0]);
    text.setAttribute('y', centroid[1]+5);
    text.setAttribute('text-anchor','middle');
    text.setAttribute('font-size','11');
    text.textContent = s.display;

    g.appendChild(poly);
    g.appendChild(text);
    board.appendChild(g);

    g.addEventListener('click', ()=> onShapeClick(g,s));
  });
}

function getCentroid(pts){
  let x = 0, y = 0, area = 0;
  for(let i=0, j=pts.length-1; i<pts.length; j=i++){
    const xi = pts[i][0], yi = pts[i][1];
    const xj = pts[j][0], yj = pts[j][1];
    const a = xj*yi - xi*yj;
    area += a;
    x += (xj + xi) * a;
    y += (yj + yi) * a;
  }
  area = area / 2;
  if(Math.abs(area) < 1e-6) return [pts[0][0], pts[0][1]];
  const cx = x / (6 * area);
  const cy = y / (6 * area);
  return [cx, cy];
}

function onShapeClick(g, shape){
  const disp = Number(g.dataset.display);
  if(disp === next){
    g.classList.add('done');
    // start timer on first correct click
    if(next === 1 && score === 0){ startTimer(); }
    // increment score
    score += 10;
    scoreNumEl.textContent = score;
    next++;
    nextNumEl.textContent = next <= total ? next : '—';
    if(next > total){ stopTimer(); showWin(); }
  } else {
    // wrong click: small penalty and shake
    score = Math.max(0, score - 3);
    scoreNumEl.textContent = score;
    g.classList.add('wrong-anim');
    setTimeout(()=> g.classList.remove('wrong-anim'), 360);
  }
}

function showWin(){ overlay.classList.remove('hidden'); }

function formatTime(ms){
  const totalSec = Math.floor(ms/1000);
  const min = Math.floor(totalSec/60).toString().padStart(2,'0');
  const sec = (totalSec % 60).toString().padStart(2,'0');
  const dec = Math.floor((ms%1000)/100);
  return `${min}:${sec}.${dec}`;
}

function startTimer(){
  if(timerInterval) return;
  startTime = Date.now() - elapsed;
  timerInterval = setInterval(()=>{
    elapsed = Date.now() - startTime;
    timerNumEl.textContent = formatTime(elapsed);
  }, 100);
}

function stopTimer(){ if(timerInterval){ clearInterval(timerInterval); timerInterval=null; } }

function resetTimer(){ stopTimer(); elapsed = 0; startTime = null; timerNumEl.textContent = formatTime(0); }

function resetGame(){ next = 1; nextNumEl.textContent = '1'; overlay.classList.add('hidden'); score = 0; scoreNumEl.textContent = '0'; resetTimer(); drawBoard(total); }

restartBtn.addEventListener('click', resetGame);
overlayRestart.addEventListener('click', resetGame);

// init
drawBoard(total);
