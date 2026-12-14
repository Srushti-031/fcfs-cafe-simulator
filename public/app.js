const COFFEE_PALETTE = [
  '#8b5a2b', '#b45309', '#6f4e37', '#a16207', '#9a3412', '#78350f', '#5c3a21'
];

let processes = [
  { id: '#1 12 Frappes', at: 0, bt: 20 },
  { id: '#2 Espresso', at: 0, bt: 2 },
  { id: '#3 Cortado', at: 0, bt: 2 },
  { id: '#4 Americano', at: 0, bt: 2 }
];

const CAFE_SCENARIOS = {
  simultaneousRush: [
    { id: '#1 12 Frappes', at: 0, bt: 20 },
    { id: '#2 Espresso', at: 0, bt: 2 },
    { id: '#3 Cortado', at: 0, bt: 2 },
    { id: '#4 Americano', at: 0, bt: 2 }
  ],
  frappeConvoy: [
    { id: '#1 12 Frappes', at: 0, bt: 20 },
    { id: '#2 Espresso', at: 1, bt: 2 },
    { id: '#3 Cortado', at: 2, bt: 2 },
    { id: '#4 Americano', at: 3, bt: 2 }
  ],
  morningRush: [
    { id: '#1 Office Box', at: 0, bt: 15 },
    { id: '#2 Black Coffee', at: 0, bt: 2 },
    { id: '#3 Iced Latte', at: 2, bt: 3 },
    { id: '#4 Croissant', at: 3, bt: 1 }
  ],
  steadyFlow: [
    { id: '#1 Cappuccino', at: 0, bt: 4 },
    { id: '#2 Flat White', at: 3, bt: 3 },
    { id: '#3 Mocha', at: 6, bt: 4 },
    { id: '#4 Macchiato', at: 10, bt: 3 }
  ]
};

let selectedCores = 1;
let lastSimulationData = null;

// Animation & Audio State
let simInterval = null;
let currentTick = 0;
let maxTick = 0;
let isPlaying = false;
let bellEnabled = true;
let simTimeline = [];

// DOM Elements
const processRows = document.getElementById('process-rows');
const addProcessBtn = document.getElementById('add-process-btn');
const runSimBtn = document.getElementById('run-sim-btn');
const ganttTimeline = document.getElementById('gantt-timeline');
const ganttLabels = document.getElementById('gantt-labels');
const ganttTimeline2 = document.getElementById('gantt-timeline-2');
const ganttLabels2 = document.getElementById('gantt-labels-2');
const ganttCore2Section = document.getElementById('gantt-core2-section');
const resultsRows = document.getElementById('results-rows');
const ganttTooltip = document.getElementById('gantt-tooltip');
const formulaInspector = document.getElementById('formula-inspector');

// Controls & Header Reputation
const clockTick = document.getElementById('clock-tick');
const scrubber = document.getElementById('timeline-scrubber');
const scrubberMax = document.getElementById('scrubber-max');
const btnPlay = document.getElementById('btn-play');
const btnStep = document.getElementById('btn-step');
const btnReset = document.getElementById('btn-reset');
const btnBell = document.getElementById('btn-bell');
const simSpeedSelect = document.getElementById('sim-speed');
const readyQueueEl = document.getElementById('ready-queue');
const pickupTrayEl = document.getElementById('pickup-tray');
const starvationProofEl = document.getElementById('starvation-proof');
const copyReportBtn = document.getElementById('copy-report-btn');
const starRatingEl = document.getElementById('cafe-star-rating');
const tipJarEl = document.getElementById('cafe-tip-jar');
const headerCoreBadge = document.getElementById('header-core-badge');

// Service Bell Chime
function playServiceBell() {
  if (!bellEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1318.5, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch (e) {}
}

btnBell.addEventListener('click', () => {
  bellEnabled = !bellEnabled;
  btnBell.textContent = bellEnabled ? '🔔 Bell: ON' : '🔕 Bell: OFF';
  btnBell.classList.toggle('muted', !bellEnabled);
  if (bellEnabled) playServiceBell();
});

function getGuestMood(waited) {
  if (waited >= 9) return { key: 'frustrated', emoji: '🥵', label: '1★ ($0 tip)', stars: 1, tip: 0 };
  if (waited >= 4) return { key: 'uneasy', emoji: '😐', label: '3★ ($1 tip)', stars: 3, tip: 1 };
  return { key: 'calm', emoji: '😌', label: '5★ ($3 tip)', stars: 5, tip: 3 };
}

function getDrinkIcon(orderId) {
  const lower = orderId.toLowerCase();
  if (lower.includes('frappe') || lower.includes('iced')) return '🧋';
  if (lower.includes('croissant') || lower.includes('tiramisu')) return '🥐';
  if (lower.includes('tea') || lower.includes('matcha')) return '🍵';
  return '☕';
}

// 1-Barista vs 2-Barista Mode Toggle
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedCores = parseInt(btn.dataset.cores, 10);

    const core2Box = document.getElementById('cpu-core-1');
    if (selectedCores === 2) {
      core2Box.classList.remove('hidden');
      ganttCore2Section.classList.remove('hidden');
      headerCoreBadge.textContent = '2 Baristas (Dual-Core SMP)';
    } else {
      core2Box.classList.add('hidden');
      ganttCore2Section.classList.add('hidden');
      headerCoreBadge.textContent = '1 Barista (Single-Core)';
    }
    runSimulation(true);
  });
});

// Concept Strip Switcher
const SLIDE_TITLES = [
  '1. Non-Preemptive Counter Queue (FIFO)',
  '2. The Rush-Hour Convoy Effect',
  '3. Café Service & OS Formulas'
];

document.querySelectorAll('.step-pill-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = parseInt(btn.dataset.slide, 10);
    document.querySelectorAll('.step-pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('wizard-title').textContent = SLIDE_TITLES[target];
    [0, 1, 2].forEach(i => {
      document.getElementById(`slide-${i}`).classList.toggle('hidden', i !== target);
    });
  });
});

// Convoy Slider (Interactive Live Preview)
const p1Slider = document.getElementById('p1-burst-slider');
const p1Label = document.getElementById('p1-bt-label');
const truck = document.getElementById('truck');
const car1 = document.querySelectorAll('.counter-visualizer .quick-cup')[0];
const car2 = document.querySelectorAll('.counter-visualizer .quick-cup')[1];

if (p1Slider) {
  const updateConvoyDemo = (val) => {
    const bt1 = parseInt(val, 10);
    p1Label.textContent = bt1;
    truck.style.width = `${150 + bt1 * 12}px`;

    const wait2 = bt1;
    const wait3 = bt1 + 2;
    const avgWt = ((0 + wait2 + wait3) / 3).toFixed(1);

    const mood2 = wait2 >= 9 ? '🥵' : (wait2 >= 4 ? '😐' : '😌');
    const mood3 = wait3 >= 9 ? '🥵' : (wait3 >= 4 ? '😐' : '😌');

    if (car1) car1.textContent = `☕ #2: Espresso (Waits ${wait2}m ${mood2})`;
    if (car2) car2.textContent = `🍵 #3: Cortado (Waits ${wait3}m ${mood3})`;

    let summaryEl = document.getElementById('convoy-live-stat');
    if (!summaryEl) {
      summaryEl = document.createElement('div');
      summaryEl.id = 'convoy-live-stat';
      summaryEl.style.cssText = 'margin-top: 0.5rem; font-size: 0.84rem; font-weight: 700; color: #9a3412;';
      truck.parentElement.insertAdjacentElement('afterend', summaryEl);
    }
    summaryEl.textContent = `Live Impact: #2 waits ${wait2}m, #3 waits ${wait3}m → Average Queue Wait = ${avgWt} mins`;
  };

  p1Slider.addEventListener('input', (e) => updateConvoyDemo(e.target.value));
  updateConvoyDemo(p1Slider.value);
}

// Render Order Ticket Table with Up/Down Tie-Breaker Reorder Buttons
function renderProcessTable() {
  processRows.innerHTML = '';
  processes.forEach((p, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <div class="reorder-btns">
          <button type="button" class="btn-move" onclick="moveProcess(${idx}, -1)" title="Move up in queue">↑</button>
          <button type="button" class="btn-move" onclick="moveProcess(${idx}, 1)" title="Move down in queue">↓</button>
        </div>
      </td>
      <td><input type="text" value="${p.id}" data-idx="${idx}" class="input-id"></td>
      <td><input type="number" min="0" value="${p.at}" data-idx="${idx}" class="input-at"></td>
      <td><input type="number" min="1" value="${p.bt}" data-idx="${idx}" class="input-bt"></td>
      <td><button class="btn btn-secondary" style="padding: 0.22rem 0.5rem; font-size: 0.7rem;" onclick="removeProcess(${idx})">✕</button></td>
    `;
    processRows.appendChild(tr);
  });

  document.querySelectorAll('.input-id').forEach(input => {
    input.addEventListener('change', (e) => {
      const val = e.target.value.trim();
      if (val) processes[e.target.dataset.idx].id = val;
    });
  });

  document.querySelectorAll('.input-at').forEach(input => {
    input.addEventListener('change', (e) => {
      processes[e.target.dataset.idx].at = parseInt(e.target.value, 10) || 0;
    });
  });

  document.querySelectorAll('.input-bt').forEach(input => {
    input.addEventListener('change', (e) => {
      processes[e.target.dataset.idx].bt = parseInt(e.target.value, 10) || 1;
    });
  });
}

function moveProcess(index, delta) {
  const newIndex = index + delta;
  if (newIndex < 0 || newIndex >= processes.length) return;
  const temp = processes[index];
  processes[index] = processes[newIndex];
  processes[newIndex] = temp;
  renderProcessTable();
  runSimulation(false);
}

function removeProcess(index) {
  if (processes.length <= 1) return alert('At least 1 drink order is required.');
  processes.splice(index, 1);
  renderProcessTable();
}

addProcessBtn.addEventListener('click', () => {
  const nextNum = processes.length + 1;
  const lastAT = processes.length ? processes[processes.length - 1].at : 0;
  processes.push({ id: `#${nextNum} House Latte`, at: lastAT + 1, bt: 4 });
  renderProcessTable();
});

// Chalkboard Quick Add
document.querySelectorAll('.btn-drink').forEach(btn => {
  btn.addEventListener('click', () => {
    const nextNum = processes.length + 1;
    const lastAT = processes.length ? processes[processes.length - 1].at : 0;
    processes.push({
      id: `#${nextNum} ${btn.dataset.drink}`,
      at: lastAT + 1,
      bt: parseInt(btn.dataset.bt, 10)
    });
    renderProcessTable();
  });
});

// Presets
document.querySelectorAll('.btn-chip').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.btn-chip').forEach(b => b.classList.remove('active-preset'));
    btn.classList.add('active-preset');
    const selected = CAFE_SCENARIOS[btn.dataset.preset];
    if (selected) {
      processes = selected.map(p => ({ ...p }));
      renderProcessTable();
      runSimulation(true);
    }
  });
});

async function runSimulation(autoPlay = true) {
  try {
    const res = await fetch('/api/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ processes, cores: selectedCores })
    });

    if (!res.ok) throw new Error('Failed to run café simulation');
    const data = await res.json();
    lastSimulationData = data;
    renderResults(data);
    buildTickTimeline(data);
    resetAnimation();
    if (autoPlay) playSimulation();
  } catch (err) {
    alert(err.message);
  }
}

runSimBtn.addEventListener('click', () => runSimulation(true));

function renderResults(data) {
  formulaInspector.classList.add('hidden');

  document.getElementById('metric-avg-wt').textContent = `${data.summary.avgWT} m`;
  document.getElementById('metric-avg-tat').textContent = `${data.summary.avgTAT} m`;
  document.getElementById('metric-cpu-util').textContent = `${data.summary.cpuUtilization}%`;
  document.getElementById('metric-throughput').textContent = `${data.summary.throughput}/m`;

  // Compute Star Rating & Tip Jar
  let totalStars = 0;
  let totalTips = 0;

  resultsRows.innerHTML = '';
  data.scheduleTable.forEach(row => {
    const mood = getGuestMood(row.wt);
    totalStars += mood.stars;
    totalTips += mood.tip;

    const tr = document.createElement('tr');
    tr.className = 'clickable-row';
    tr.innerHTML = `
      <td><strong>${getDrinkIcon(row.id)} ${row.id}</strong></td>
      <td>#${row.core}</td>
      <td>${row.at}m</td>
      <td>${row.bt}m</td>
      <td>${row.ct}m</td>
      <td>${row.tat}m</td>
      <td>${row.wt}m</td>
      <td><span class="table-mood-badge ${mood.key}">${mood.emoji} ${mood.label}</span></td>
    `;
    tr.addEventListener('click', () => {
      formulaInspector.classList.remove('hidden');
      formulaInspector.innerHTML = `
        <strong>📐 Receipt Breakdown (${row.id} — Barista #${row.core}):</strong>
        TAT = <code>${row.ct} − ${row.at} = ${row.tat}m</code> &bull;
        WT = <code>${row.tat} − ${row.bt} = ${row.wt}m</code>
      `;
    });
    resultsRows.appendChild(tr);
  });

  const avgStars = data.scheduleTable.length ? (totalStars / data.scheduleTable.length).toFixed(1) : '5.0';
  starRatingEl.textContent = `★ ${avgStars}`;
  tipJarEl.textContent = `💰 $${totalTips} Tips`;

  // Render Stacked Dual Gantt (FCFS vs SJF)
  document.getElementById('bench-fcfs-wt-label').textContent = `Avg WT: ${data.summary.avgWT} min`;
  document.getElementById('bench-sjf-wt-label').textContent = `Avg WT: ${data.benchmark.sjfAvgWT} min`;
  const diffNum = parseFloat(data.benchmark.wtDiff);
  document.getElementById('bench-diff-wt').textContent = diffNum >= 0 ? `+${data.benchmark.wtDiff} min` : `${data.benchmark.wtDiff} min (Dual-Core Gain!)`;

  renderMiniStaticGantt('dual-gantt-fcfs', data.gantt, data.summary.totalDuration);
  renderMiniStaticGantt('dual-gantt-sjf', data.benchmark.sjfGantt, data.benchmark.sjfTotalDuration);

  const totalBurst = data.scheduleTable.reduce((acc, r) => acc + r.bt, 0);
  starvationProofEl.innerHTML = `✅ <strong>Starvation-Free Proof:</strong> With ${data.scheduleTable.length} orders totaling <strong>${totalBurst} min</strong> of prep time across ${selectedCores} barista(s), every ticket's wait is bounded — <strong>0% Starvation</strong>.`;
}

function renderMiniStaticGantt(containerId, blocks, duration) {
  const el = document.getElementById(containerId);
  el.innerHTML = '';
  if (!blocks || duration <= 0) return;

  blocks.forEach((b, idx) => {
    const pct = (b.duration / duration) * 100;
    const seg = document.createElement('div');
    seg.className = `mini-gantt-seg ${b.id === 'IDLE' ? 'idle' : ''}`;
    seg.style.width = `${pct}%`;
    if (b.id !== 'IDLE') {
      const pNum = parseInt(b.id.replace(/\D/g, ''), 10) || (idx + 1);
      seg.style.backgroundColor = COFFEE_PALETTE[(pNum - 1) % COFFEE_PALETTE.length];
    }
    seg.textContent = `${b.id} (${b.duration}m)`;
    el.appendChild(seg);
  });
}

copyReportBtn.addEventListener('click', () => {
  if (!lastSimulationData) return;
  const lines = [
    `=== FCFS CPU Scheduling (${selectedCores}-Core La Bella Espresso Bar) ===`,
    `Avg Waiting Time (WT): ${lastSimulationData.summary.avgWT} min`,
    `Avg Turnaround Time (TAT): ${lastSimulationData.summary.avgTAT} min`,
    `Barista Utilization: ${lastSimulationData.summary.cpuUtilization}%`,
    `SJF 1-Core Benchmark Avg WT: ${lastSimulationData.benchmark.sjfAvgWT} min`,
    '',
    'Order | Core | AT | BT | CT | TAT | WT',
    ...lastSimulationData.scheduleTable.map(r => `${r.id} | #${r.core} | ${r.at} | ${r.bt} | ${r.ct} | ${r.tat} | ${r.wt}`)
  ];
  navigator.clipboard.writeText(lines.join('\n')).then(() => {
    const orig = copyReportBtn.textContent;
    copyReportBtn.textContent = '✅ Copied!';
    setTimeout(() => { copyReportBtn.textContent = orig; }, 1800);
  });
});

// ----------------- MULTI-CORE TICK-BY-TICK BARISTA ENGINE -----------------

function buildTickTimeline(data) {
  simTimeline = [];
  maxTick = data.summary.totalDuration;
  scrubber.max = maxTick;
  scrubberMax.textContent = `${maxTick}m`;

  let procCopies = processes.map((p, idx) => ({
    id: p.id,
    at: parseInt(p.at, 10),
    bt: parseInt(p.bt, 10),
    remaining: parseInt(p.bt, 10),
    origIdx: idx,
    totalWaited: 0
  }));

  let readyQ = [];
  let completedList = [];
  const activeCores = Array(selectedCores).fill(null);

  for (let t = 0; t <= maxTick; t++) {
    let justCompleted = false;

    const newlyArrived = procCopies.filter(p => p.at === t);
    newlyArrived.sort((a, b) => a.origIdx - b.origIdx);
    newlyArrived.forEach(p => readyQ.push(p));

    // Check finished orders on each core
    for (let c = 0; c < selectedCores; c++) {
      if (activeCores[c] && activeCores[c].remaining === 0) {
        completedList.push(activeCores[c].id);
        activeCores[c] = null;
        justCompleted = true;
      }
    }

    // Dispatch waiting orders to free cores in FIFO order
    for (let c = 0; c < selectedCores; c++) {
      if (!activeCores[c] && readyQ.length > 0) {
        const nextOrder = readyQ.shift();
        nextOrder.totalWaited = Math.max(0, t - nextOrder.at);
        activeCores[c] = nextOrder;
      }
    }

    simTimeline.push({
      tick: t,
      cores: activeCores.map(coreProc =>
        coreProc
          ? {
              id: coreProc.id,
              remaining: coreProc.remaining,
              totalBt: coreProc.bt,
              waited: coreProc.totalWaited
            }
          : (t === maxTick ? { done: true } : null)
      ),
      readyQueue: readyQ.map(p => ({ id: p.id, at: p.at })),
      completed: [...completedList],
      justCompleted
    });

    for (let c = 0; c < selectedCores; c++) {
      if (activeCores[c] && activeCores[c].remaining > 0) {
        activeCores[c].remaining--;
      }
    }
  }
}

function updateFrame(tick, triggerSound = false) {
  clockTick.textContent = tick;
  scrubber.value = tick;

  const snapshot = simTimeline[tick] || { cores: [], readyQueue: [], completed: [] };

  if (triggerSound && snapshot.justCompleted) {
    playServiceBell();
  }

  // Hanging Ticket Rail
  readyQueueEl.innerHTML = '';
  const allDone = snapshot.cores.every(c => c && c.done);
  if (!snapshot.readyQueue || snapshot.readyQueue.length === 0) {
    readyQueueEl.innerHTML = allDone
      ? '<span class="empty-hint">All tickets served — rail clear! 🎉</span>'
      : '<span class="empty-hint">No guests waiting in line right now ☕</span>';
  } else {
    snapshot.readyQueue.forEach(item => {
      const waited = Math.max(0, tick - item.at);
      const mood = getGuestMood(waited);

      const pill = document.createElement('div');
      pill.className = `queue-pill mood-${mood.key}`;
      pill.innerHTML = `
        <span class="pill-emoji">${mood.emoji}</span>
        <div class="pill-info">
          <span class="pill-id">${item.id}</span>
          <span class="pill-wait">Waited: ${waited}m</span>
        </div>
      `;
      readyQueueEl.appendChild(pill);
    });
  }

  // Update Barista Stations (Core 0 & Core 1) with Exact CPU Work Progress
  for (let c = 0; c < selectedCores; c++) {
    const stationBox = document.getElementById(`cpu-core-${c}`);
    const stateEl = document.getElementById(`core-state-${c}`);
    const detailsEl = document.getElementById(`core-details-${c}`);
    const fillEl = document.getElementById(`coffee-fill-${c}`);
    const progEl = document.getElementById(`brew-progress-bar-${c}`);

    const coreSnap = snapshot.cores[c];
    if (coreSnap && !coreSnap.done) {
      const coreMood = getGuestMood(coreSnap.waited);
      const brewedSoFar = coreSnap.totalBt - coreSnap.remaining;
      const fillPct = coreSnap.totalBt > 0
        ? Math.min(100, Math.round((brewedSoFar / coreSnap.totalBt) * 100))
        : 0;

      fillEl.style.height = `${fillPct}%`;
      progEl.style.width = `${fillPct}%`;
      stateEl.textContent = `Brewing: ${coreSnap.id} (${fillPct}%)`;
      detailsEl.textContent = `Work Done: ${brewedSoFar}/${coreSnap.totalBt}m • Left: ${coreSnap.remaining}m • Waited: ${coreSnap.waited}m ${coreMood.emoji}`;
      stationBox.classList.add('brewing');
    } else if (coreSnap && coreSnap.done) {
      fillEl.style.height = '100%';
      progEl.style.width = '100%';
      stateEl.textContent = 'ALL ORDERS SERVED';
      detailsEl.textContent = 'Shift complete!';
      stationBox.classList.remove('brewing');
    } else {
      fillEl.style.height = '0%';
      progEl.style.width = '0%';
      stateEl.textContent = 'BARISTA IDLE';
      detailsEl.textContent = 'Wiping steam wand...';
      stationBox.classList.remove('brewing');
    }
  }

  // Served Pickup Counter
  pickupTrayEl.innerHTML = '';
  if (!snapshot.completed || snapshot.completed.length === 0) {
    pickupTrayEl.innerHTML = '<span class="empty-hint">No drinks served yet</span>';
  } else {
    snapshot.completed.forEach(orderId => {
      const badge = document.createElement('span');
      badge.className = 'served-badge';
      badge.textContent = `${getDrinkIcon(orderId)} ${orderId}`;
      pickupTrayEl.appendChild(badge);
    });
  }

  // Render Live Gantt Charts for Core 1 and (if active) Core 2
  if (lastSimulationData && lastSimulationData.coreTimelines) {
    renderGanttTrack(ganttTimeline, ganttLabels, lastSimulationData.coreTimelines[0], tick);
    if (selectedCores === 2 && lastSimulationData.coreTimelines[1]) {
      renderGanttTrack(ganttTimeline2, ganttLabels2, lastSimulationData.coreTimelines[1], tick);
    }
  }
}

function renderGanttTrack(timelineEl, labelsEl, blocks, currentTick) {
  timelineEl.innerHTML = '';
  labelsEl.innerHTML = '';
  if (!blocks || maxTick === 0) return;

  blocks.forEach((block, idx) => {
    if (block.start >= currentTick) return;

    const visibleEnd = Math.min(block.end, currentTick);
    const visibleDuration = visibleEnd - block.start;
    const widthPct = (visibleDuration / maxTick) * 100;

    const div = document.createElement('div');
    div.className = `gantt-block ${block.id === 'IDLE' ? 'idle' : ''}`;
    div.style.width = `${widthPct}%`;

    if (block.id !== 'IDLE') {
      const pNum = parseInt(block.id.replace(/\D/g, ''), 10) || (idx + 1);
      div.style.backgroundColor = COFFEE_PALETTE[(pNum - 1) % COFFEE_PALETTE.length];
    }
    div.textContent = visibleDuration > 0 ? block.id : '';

    div.addEventListener('mousemove', (e) => {
      ganttTooltip.classList.remove('hidden');
      ganttTooltip.style.left = `${e.clientX + 12}px`;
      ganttTooltip.style.top = `${e.clientY - 38}px`;
      ganttTooltip.innerHTML = block.id === 'IDLE'
        ? `<strong>Barista Idle</strong>: ${block.start}m → ${block.end}m (${block.duration}m)`
        : `<strong>${block.id}</strong>: ${block.start}m → ${block.end}m (Prep: ${block.duration}m)`;
    });
    div.addEventListener('mouseleave', () => {
      ganttTooltip.classList.add('hidden');
    });

    timelineEl.appendChild(div);

    const startSpan = document.createElement('span');
    startSpan.style.position = 'absolute';
    startSpan.style.left = `${(block.start / maxTick) * 100}%`;
    startSpan.textContent = `${block.start}m`;
    labelsEl.appendChild(startSpan);

    if (visibleEnd === block.end) {
      const endSpan = document.createElement('span');
      endSpan.style.position = 'absolute';
      endSpan.style.left = `${(block.end / maxTick) * 100}%`;
      endSpan.textContent = `${block.end}m`;
      labelsEl.appendChild(endSpan);
    }
  });
}

function playSimulation() {
  if (isPlaying) {
    pauseSimulation();
    return;
  }
  isPlaying = true;
  btnPlay.textContent = '⏸ Pause';

  const speed = parseInt(simSpeedSelect.value, 10);
  simInterval = setInterval(() => {
    if (currentTick < maxTick) {
      currentTick++;
      updateFrame(currentTick, true);
    } else {
      pauseSimulation();
    }
  }, speed);
}

function pauseSimulation() {
  isPlaying = false;
  btnPlay.textContent = '▶ Brew';
  clearInterval(simInterval);
}

function resetAnimation() {
  pauseSimulation();
  currentTick = 0;
  updateFrame(0, false);
}

function stepForward() {
  if (currentTick < maxTick) {
    currentTick++;
    updateFrame(currentTick, true);
  }
}

scrubber.addEventListener('input', (e) => {
  pauseSimulation();
  currentTick = parseInt(e.target.value, 10);
  updateFrame(currentTick, false);
});

btnPlay.addEventListener('click', playSimulation);
btnReset.addEventListener('click', resetAnimation);
btnStep.addEventListener('click', stepForward);
simSpeedSelect.addEventListener('change', () => {
  if (isPlaying) {
    pauseSimulation();
    playSimulation();
  }
});

// Initialize on page load
renderProcessTable();
runSimulation(false);