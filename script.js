// Color+ version with start cash and simple effects

const MAX_LEVELS = 250;
const TICK_MS = 100;
const POWER_MINUTES = 5;

const ORE_TABLE = [
  {name:"Dirt", base:1, hardness:1, cls:""},
  {name:"Cobblestone", base:2, hardness:1.5, cls:""},
  {name:"Coal", base:4, hardness:1.8, cls:""},
  {name:"Iron", base:8, hardness:2.2, cls:"ore-iron"},
  {name:"Copper", base:10, hardness:2.4, cls:"ore-copper"},
  {name:"Silver", base:18, hardness:2.7, cls:""},
  {name:"Gold", base:30, hardness:3.0, cls:"ore-gold"},
  {name:"Emerald", base:60, hardness:3.5, cls:"ore-emerald"},
  {name:"Diamond", base:120, hardness:4.0, cls:"ore-diamond"},
  {name:"Platinum", base:200, hardness:4.5, cls:""},
  {name:"Ruby", base:260, hardness:5.0, cls:"ore-ruby"},
  {name:"Sapphire", base:300, hardness:5.4, cls:"ore-sapphire"},
  {name:"Obsidian", base:450, hardness:6.0, cls:""},
  {name:"Mythril", base:800, hardness:7.0, cls:""},
  {name:"Titanium", base:1200, hardness:8.0, cls:""},
];

const PICKAXES = [
  "Wood","Stone","Iron","Bronze","Silver","Gold","Platinum","Emerald",
  "Diamond","Obsidian","Mythril","Titanium","Stellar","Quantum","Nova",
  "Void","Aether","Dragon","Celestial","Eclipse","Phoenix","Nebula","Cosmic",
  "God-Tier","Omega"
];

function clamp(n,min,max){return Math.max(min,Math.min(max,n));}
function fmt(n){ if(n>=1e12) return (n/1e12).toFixed(2)+"T"; if(n>=1e9) return (n/1e9).toFixed(2)+"B"; if(n>=1e6) return (n/1e6).toFixed(2)+"M"; if(n>=1e3) return (n/1e3).toFixed(2)+"K"; return Math.floor(n); }

// Particles
const fx = (()=>{
  const canvas = document.getElementById("fxCanvas");
  const ctx = canvas.getContext("2d");
  let w=0,h=0,parts=[];
  function resize(){ w=canvas.width=innerWidth; h=canvas.height=innerHeight; }
  addEventListener("resize", resize); resize();
  function spawn(x,y,color){ for(let i=0;i<18;i++){ parts.push({x,y, vx:(Math.random()-0.5)*4, vy:-Math.random()*3-1, a:1, color}); } }
  function tick(){
    ctx.clearRect(0,0,w,h);
    for(const p of parts){
      p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.a -= 0.02;
    }
    parts = parts.filter(p=>p.a>0);
    for(const p of parts){
      ctx.globalAlpha = p.a;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 3, 3);
    }
    requestAnimationFrame(tick);
  }
  tick();
  return {spawn};
})();

// --- State ---
let state = {
  coins: 250000, // start with cash
  gems: 50,
  area: 1,
  currentLevel: 1,
  viewLevel: 1,
  maxLevels: MAX_LEVELS,
  rebirths: 0,
  coinMult: 1,
  coinMultUntil: 0,
  turboElevUntil: 0,
  pickaxeTier: 2, // start a bit stronger
  drillOwned: false,

  elevator: { speed: 1.2, capacity: 150, carrying: 0 },
  bucket: { level: 1, capacity: 100, fill: 0 },
  levels: {},
  dailyWheelLast: 0,
};

// Upgrades
let minerGlobalUpgrades = {speed:1, capacity:1};
let elevatorUpgrades = {speed:0, capacity:0};

function initLevels(){
  for(let i=1;i<=MAX_LEVELS;i++){
    if(!state.levels[i]){
      const oreIndex = clamp(Math.floor((i-1)/10),0,ORE_TABLE.length-1);
      state.levels[i] = { unlocked: i===1, miners: [], oreIndex, bucketCap: 100+(i-1)*10 };
    }
  }
}
initLevels();

// DOM
const el = (id)=>document.getElementById(id);
const coinsEl = el("coins");
const gemsEl = el("gems");
const currentLevelEl = el("currentLevel");
const maxLevelsEl = el("maxLevels");
const rebirthsEl = el("rebirths");
const coinMultEl = el("coinMult");
const elevatorInfoEl = el("elevatorInfo");
const oresRow = el("oresRow");
const minersList = el("minersList");
const levelCostHint = el("levelCostHint");
const minerCostHint = el("minerCostHint");
const minerUpHint = el("minerUpHint");
const pickaxeHint = el("pickaxeHint");
const drillHint = el("drillHint");
const elevHint = el("elevHint");
const powerupHint = el("powerupHint");
const spinHint = el("spinHint");
const spinResult = el("spinResult");
const rebirthHint = el("rebirthHint");
const areaHint = el("areaHint");
const bucketLevelEl = el("bucketLevel");
const bucketFillEl = el("bucketFill");
const bucketCapEl = el("bucketCap");
const viewLevelEl = el("viewLevel");
const elevatorCarEl = el("elevatorCar");

// Costs
function levelCost(level){ return Math.floor(100 * Math.pow(1.18, level-1)); }
function minerCost(level, count){ return Math.floor(50 * Math.pow(1.2, (level-1)) * Math.pow(1.35, count)); }
function minerSpeedUpCost(){ return Math.floor(200 * Math.pow(1.8, minerGlobalUpgrades.speed||0)); }
function minerCapUpCost(){ return Math.floor(200 * Math.pow(1.8, minerGlobalUpgrades.capacity||0)); }
function pickaxeUpCost(){ return Math.floor(500 * Math.pow(2.1, state.pickaxeTier)); }
function drillCost(){ return 5000 * (state.drillOwned?2:1); }
function elevatorSpeedCost(){ return Math.floor(300 * Math.pow(2, elevatorUpgrades.speed||0)); }
function elevatorCapCost(){ return Math.floor(300 * Math.pow(2, elevatorUpgrades.capacity||0)); }

// Stats formulas
function minerBaseSpeed(){
  const tier = state.pickaxeTier;
  const pickBoost = 1 + tier*0.15;
  const rebirthBoost = 1 + state.rebirths*0.05;
  const global = 1 + (minerGlobalUpgrades.speed*0.2);
  return pickBoost * rebirthBoost * global;
}
function minerBaseCapacity(){ return 5 + minerGlobalUpgrades.capacity*5 + state.rebirths; }
function elevatorBaseSpeed(){ const turbo = (Date.now() < state.turboElevUntil) ? 2.5 : 1.0; return (state.elevator.speed + elevatorUpgrades.speed*0.5) * turbo; }
function elevatorBaseCapacity(){ return state.elevator.capacity + elevatorUpgrades.capacity*100; }
function coinMultiplier(){ let mult = state.coinMult; if(Date.now() < state.coinMultUntil) mult *= 2; return mult; }

// Ticker
function tick(){
  const lvl = state.currentLevel;
  const L = state.levels[lvl]; if(!L || !L.unlocked) return;

  const bucketCap = L.bucketCap + state.rebirths*10;
  bucketLevelEl.textContent = lvl;
  bucketCapEl.textContent = bucketCap;
  state.bucket.fill = clamp(state.bucket.fill, 0, bucketCap);

  const ore = ORE_TABLE[L.oreIndex];
  const hardness = ore.hardness;
  const perMiner = minerBaseSpeed() / hardness * 0.8;
  const perMinerCarryCap = minerBaseCapacity();

  let minedThisTick = 0;
  for(const m of L.miners){
    m.carry = Math.min(perMinerCarryCap, m.carry + perMiner);
    if(m.carry >= perMinerCarryCap){
      const space = bucketCap - state.bucket.fill;
      const dump = Math.min(space, m.carry);
      state.bucket.fill += dump;
      m.carry -= dump;
      // sparkle for rare ores
      if(ore.base >= 60){ fx.spawn(innerWidth*0.75, innerHeight*0.35, ore.base>=200?"#ffea00":"#00ffe1"); }
    }
    minedThisTick += perMiner;
  }

  // animate elevator faster if turbo
  if(Date.now() < state.turboElevUntil) elevatorCarEl.classList.add("glow"); else elevatorCarEl.classList.remove("glow");

  const elevSpd = elevatorBaseSpeed();
  const elevCap = elevatorBaseCapacity();
  const move = Math.min(state.bucket.fill, elevSpd * 2);
  const canCarry = Math.min(elevCap - state.elevator.carrying, move);
  state.elevator.carrying += canCarry;
  state.bucket.fill -= canCarry;

  if(state.elevator.carrying >= elevCap || (state.bucket.fill<=0 && state.elevator.carrying>0)){
    const worth = ore.base * (1 + (lvl-1)*0.03);
    const payout = state.elevator.carrying * worth * coinMultiplier();
    state.coins += payout;
    state.elevator.carrying = 0;
    // payout sparkles
    fx.spawn(innerWidth*0.2, innerHeight*0.18, "#ffd166");
  }
}

function oreBadge(ore){
  const div = document.createElement("div");
  div.className = "badge ore "+(ore.cls||"");
  div.innerHTML = `<span class="oreDot"></span>${ore.name} • base ${fmt(ore.base)} • hard ${ore.hardness}`;
  return div;
}

// Refresh UI
function refresh(){
  const lvl = state.currentLevel;
  const L = state.levels[lvl];
  coinsEl.textContent = fmt(state.coins);
  gemsEl.textContent = fmt(state.gems);
  currentLevelEl.textContent = lvl;
  maxLevelsEl.textContent = MAX_LEVELS;
  rebirthsEl.textContent = state.rebirths;
  coinMultEl.textContent = coinMultiplier().toFixed(1)+"x";
  elevatorInfoEl.textContent = `spd ${elevatorBaseSpeed().toFixed(2)} / cap ${fmt(elevatorBaseCapacity())}`;
  bucketFillEl.textContent = Math.floor(state.bucket.fill);
  viewLevelEl.textContent = state.viewLevel;

  // Ores display
  const view = state.levels[state.viewLevel];
  oresRow.innerHTML = "";
  oresRow.appendChild(oreBadge(ORE_TABLE[view.oreIndex]));
  const unlockedBadge = document.createElement("div");
  unlockedBadge.className = "badge";
  unlockedBadge.textContent = view.unlocked ? "Unlocked" : "Locked";
  oresRow.appendChild(unlockedBadge);

  // Miners list
  minersList.innerHTML = "";
  L.miners.forEach((m,i)=>{
    const c = document.createElement("div");
    c.className="card";
    c.innerHTML = `<strong>Miner #${i+1}</strong><br/>Carry: ${m.carry.toFixed(1)} / ${minerBaseCapacity()}<br/>Speed: ${minerBaseSpeed().toFixed(2)}`;
    const icon = document.createElement("div");
    icon.className="minerIcon";
    c.appendChild(icon);
    minersList.appendChild(c);
  });

  // Hints
  levelCostHint.textContent = `Cost: ${fmt(levelCost(nextUnlockableLevelIndex()))}`;
  minerCostHint.textContent = `Cost: ${fmt(minerCost(lvl, L.miners.length))} (owned ${L.miners.length}/10)`;
  minerUpHint.textContent = `SpeedUp: ${fmt(minerSpeedUpCost())} • CapUp: ${fmt(minerCapUpCost())}`;
  pickaxeHint.textContent = `Tier ${state.pickaxeTier+1}/25 • Next: ${PICKAXES[state.pickaxeTier+1]||"Max"} • Cost: ${fmt(pickaxeUpCost())}`;
  drillHint.textContent = state.drillOwned ? "Owned" : `Cost: ${fmt(drillCost())} (Req: Rebirth ≥ 3)`;
  elevHint.textContent = `SpeedUp: ${fmt(elevatorSpeedCost())} • CapUp: ${fmt(elevatorCapCost())}`;
  powerupHint.textContent = `TurboElev 5m / 2x Coins 5m`;
  spinHint.textContent = canSpin() ? "Ready!" : "Come back tomorrow";
  rebirthHint.textContent = `Reset for permanent boosts (needs ≥ 100,000 coins).`;
  areaHint.textContent = state.rebirths>=25 ? "Unlocked! Switch to Area 2 (placeholder)" : "Need 25 rebirths";
}

// Next locked level
function nextUnlockableLevelIndex(){
  for(let i=1;i<=MAX_LEVELS;i++){ if(!state.levels[i].unlocked) return i; }
  return MAX_LEVELS;
}

// Actions
document.getElementById("buyLevelBtn").onclick = ()=>{
  const idx = nextUnlockableLevelIndex(); if(idx>MAX_LEVELS) return;
  const cost = levelCost(idx);
  if(state.coins >= cost){
    state.coins -= cost;
    state.levels[idx].unlocked = true;
    state.currentLevel = idx;
    state.viewLevel = idx;
    state.levels[idx].bucketCap = 100 + (idx-1)*10;
    fx.spawn(innerWidth*0.5, innerHeight*0.25, "#56ff6a");
    refresh();
  }
};
document.getElementById("prevLevelBtn").onclick = ()=>{ state.viewLevel = clamp(state.viewLevel-1, 1, MAX_LEVELS); refresh(); };
document.getElementById("nextLevelBtn").onclick = ()=>{ state.viewLevel = clamp(state.viewLevel+1, 1, MAX_LEVELS); refresh(); };

document.getElementById("buyMinerBtn").onclick = ()=>{
  const lvl = state.currentLevel;
  const L = state.levels[lvl];
  if(L.miners.length>=10) return;
  const cost = minerCost(lvl, L.miners.length);
  if(state.coins >= cost){
    state.coins -= cost;
    L.miners.push({carry:0});
    fx.spawn(innerWidth*0.65, innerHeight*0.55, "#00e7ff");
    refresh();
  }
};
document.getElementById("minerSpeedUpBtn").onclick = ()=>{
  const cost = minerSpeedUpCost();
  if(state.coins >= cost){
    state.coins -= cost;
    minerGlobalUpgrades.speed++;
    refresh();
  }
};
document.getElementById("minerCapUpBtn").onclick = ()=>{
  const cost = minerCapUpCost();
  if(state.coins >= cost){
    state.coins -= cost;
    minerGlobalUpgrades.capacity++;
    refresh();
  }
};

document.getElementById("pickaxeUpBtn").onclick = ()=>{
  if(state.pickaxeTier>=PICKAXES.length-1) return;
  const cost = pickaxeUpCost();
  if(state.coins >= cost){
    state.coins -= cost;
    state.pickaxeTier++;
    fx.spawn(innerWidth*0.35, innerHeight*0.58, "#ff9a00");
    refresh();
  }
};
document.getElementById("buyDrillBtn").onclick = ()=>{
  if(state.rebirths < 3){ alert("You need at least 3 rebirths to buy a drill."); return; }
  const cost = drillCost();
  if(state.coins >= cost){
    state.coins -= cost; state.drillOwned = true;
    const L = state.levels[state.currentLevel];
    L.miners.push({carry:0, drill:true});
    fx.spawn(innerWidth*0.65, innerHeight*0.55, "#ff00e1");
    refresh();
  }
};

document.getElementById("elevSpeedUpBtn").onclick = ()=>{
  const cost = elevatorSpeedCost();
  if(state.coins >= cost){
    state.coins -= cost; elevatorUpgrades.speed++; state.elevator.speed += 0.5; refresh();
  }
};
document.getElementById("elevCapUpBtn").onclick = ()=>{
  const cost = elevatorCapCost();
  if(state.coins >= cost){
    state.coins -= cost; elevatorUpgrades.capacity++; state.elevator.capacity += 100; refresh();
  }
};
document.getElementById("turboElevBtn").onclick = ()=>{ state.turboElevUntil = Date.now() + POWER_MINUTES*60*1000; refresh(); };
document.getElementById("turboCoinBtn").onclick = ()=>{ state.coinMultUntil = Date.now() + POWER_MINUTES*60*1000; refresh(); };

function canSpin(){ if(!state.dailyWheelLast) return true; const last = new Date(state.dailyWheelLast); const now = new Date(); return last.toDateString() !== now.toDateString(); }
document.getElementById("spinBtn").onclick = ()=>{
  if(!canSpin()){ spinResult.textContent = "Come back tomorrow!"; return; }
  state.dailyWheelLast = Date.now();
  const rewards = [
    {t:"2x Coins (5m)", fn:()=>{state.coinMultUntil = Date.now()+POWER_MINUTES*60*1000;}},
    {t:"Turbo Elevator (5m)", fn:()=>{state.turboElevUntil = Date.now()+POWER_MINUTES*60*1000;}},
    {t:"+20,000 Coins", fn:()=>{state.coins += 20000;}},
    {t:"+30 Gems", fn:()=>{state.gems += 30;}},
    {t:"Lucky Cache (+100,000 Coins)", fn:()=>{state.coins += 100000;}},
  ];
  const r = rewards[Math.floor(Math.random()*rewards.length)];
  r.fn();
  spinResult.textContent = "Wheel reward: " + r.t;
  fx.spawn(innerWidth*0.5, innerHeight*0.15, "#ffffff");
  refresh();
};

document.getElementById("rebirthBtn").onclick = ()=>{
  if(state.coins < 100000){ alert("You need at least 100,000 coins to rebirth."); return; }
  state.rebirths += 1;
  const keepGems = state.gems;
  const keepRebs = state.rebirths;
  const keepArea = state.area;
  const keepPickIdx = Math.min(state.pickaxeTier, 1 + Math.floor(keepRebs/5));
  state = {
    coins: 250000, gems: keepGems, area: keepArea, currentLevel: 1, viewLevel:1,
    maxLevels: MAX_LEVELS, rebirths: keepRebs, coinMult: 1, coinMultUntil:0,
    turboElevUntil:0, pickaxeTier: keepPickIdx, drillOwned:false,
    elevator:{speed:1.2, capacity:150, carrying:0},
    bucket:{level:1, capacity:100, fill:0},
    levels:{}, dailyWheelLast:0
  };
  minerGlobalUpgrades = {speed:1, capacity:1};
  elevatorUpgrades = {speed:0, capacity:0};
  initLevels();
  fx.spawn(innerWidth*0.5, innerHeight*0.2, "#ff00e1");
  refresh();
};

document.getElementById("areaBtn").onclick = ()=>{
  if(state.rebirths < 25){ alert("Need 25 rebirths to unlock Area 2."); return; }
  alert("Area 2 placeholder: new ores & stronger start (prototype keeps Area 1 running).");
};

document.getElementById("grantGemsBtn").onclick = ()=>{ state.gems += 100; refresh(); };
document.getElementById("grantCoinsBtn").onclick = ()=>{ state.coins += 10000; refresh(); };

// Save/Load/Reset
document.getElementById("saveBtn").onclick = ()=>{
  localStorage.setItem("mine-tycoon-save-color", JSON.stringify({state, minerGlobalUpgrades, elevatorUpgrades}));
  alert("Saved!");
};
document.getElementById("loadBtn").onclick = ()=>{
  const s = localStorage.getItem("mine-tycoon-save-color");
  if(!s) return alert("No save found.");
  const data = JSON.parse(s);
  state = data.state;
  minerGlobalUpgrades = data.minerGlobalUpgrades || {speed:1, capacity:1};
  elevatorUpgrades = data.elevatorUpgrades || {speed:0, capacity:0};
  initLevels();
  refresh();
};
document.getElementById("resetBtn").onclick = ()=>{
  if(!confirm("Hard reset?")) return;
  localStorage.removeItem("mine-tycoon-save-color");
  state = {
    coins: 250000, gems: 50, area:1, currentLevel:1, viewLevel:1,
    maxLevels: MAX_LEVELS, rebirths: 0, coinMult: 1, coinMultUntil:0,
    turboElevUntil:0, pickaxeTier: 2, drillOwned:false,
    elevator:{speed:1.2, capacity:150, carrying:0},
    bucket:{level:1, capacity:100, fill:0},
    levels:{}, dailyWheelLast:0
  };
  minerGlobalUpgrades = {speed:1, capacity:1};
  elevatorUpgrades = {speed:0, capacity:0};
  initLevels();
  refresh();
};

setInterval(()=>{ tick(); refresh(); }, TICK_MS);
refresh();
