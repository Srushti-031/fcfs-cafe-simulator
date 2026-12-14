const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// FCFS Scheduling Algorithm (Supports 1 Barista / Single-Core or 2 Baristas / Dual-Core SMP)
function computeFCFS(rawProcesses, coreCount = 1) {
  const numCores = Math.max(1, Math.min(2, parseInt(coreCount, 10) || 1));

  // Sort primarily by Arrival Time (AT), secondarily by input order (deterministic FIFO)
  const processes = rawProcesses.map((p, idx) => ({
    id: p.id,
    at: parseInt(p.at, 10),
    bt: parseInt(p.bt, 10),
    origIdx: idx
  })).sort((a, b) => a.at - b.at || a.origIdx - b.origIdx);

  // Track when each barista/core becomes free
  const coreFreeAt = Array(numCores).fill(0);
  const coreTimelines = Array.from({ length: numCores }, () => []);
  const scheduleTable = [];

  processes.forEach(p => {
    // Pick the core that frees up earliest (ties go to Core 0)
    let chosenCore = 0;
    for (let c = 1; c < numCores; c++) {
      if (coreFreeAt[c] < coreFreeAt[chosenCore]) {
        chosenCore = c;
      }
    }

    let start = coreFreeAt[chosenCore];
    if (start < p.at) {
      coreTimelines[chosenCore].push({
        id: 'IDLE',
        start,
        end: p.at,
        duration: p.at - start
      });
      start = p.at;
    }

    const end = start + p.bt;
    coreFreeAt[chosenCore] = end;

    const ct = end;
    const tat = ct - p.at;
    const wt = tat - p.bt;

    coreTimelines[chosenCore].push({
      id: p.id,
      start,
      end,
      duration: p.bt,
      core: chosenCore + 1
    });

    scheduleTable.push({
      id: p.id,
      at: p.at,
      bt: p.bt,
      ct,
      tat,
      wt,
      core: chosenCore + 1,
      origIdx: p.origIdx
    });
  });

  const totalDuration = Math.max(...coreFreeAt, 0);
  const totalTAT = scheduleTable.reduce((acc, curr) => acc + curr.tat, 0);
  const totalWT = scheduleTable.reduce((acc, curr) => acc + curr.wt, 0);
  const totalBusyTime = processes.reduce((acc, curr) => acc + curr.bt, 0);
  const totalCapacity = totalDuration * numCores;

  return {
    cores: numCores,
    scheduleTable: scheduleTable.sort((a, b) => a.origIdx - b.origIdx),
    gantt: coreTimelines[0],
    coreTimelines,
    summary: {
      avgTAT: scheduleTable.length ? (totalTAT / scheduleTable.length).toFixed(2) : 0,
      avgWT: scheduleTable.length ? (totalWT / scheduleTable.length).toFixed(2) : 0,
      totalDuration,
      cpuUtilization: totalCapacity > 0 ? ((totalBusyTime / totalCapacity) * 100).toFixed(1) : 0,
      throughput: totalDuration > 0 ? (scheduleTable.length / totalDuration).toFixed(3) : 0
    }
  };
}

// SJF (Non-preemptive, Single-Core) for Dual-Gantt Benchmark Comparison
function computeSJF(rawProcesses) {
  let processes = rawProcesses.map((p, idx) => ({
    id: p.id,
    at: parseInt(p.at, 10),
    bt: parseInt(p.bt, 10),
    origIdx: idx,
    completed: false
  }));

  let currentTime = 0;
  let completedCount = 0;
  const scheduleTable = [];
  const sjfGantt = [];

  while (completedCount < processes.length) {
    const ready = processes.filter(p => !p.completed && p.at <= currentTime);

    if (ready.length === 0) {
      const nextArrival = Math.min(...processes.filter(p => !p.completed).map(p => p.at));
      sjfGantt.push({
        id: 'IDLE',
        start: currentTime,
        end: nextArrival,
        duration: nextArrival - currentTime
      });
      currentTime = nextArrival;
      continue;
    }

    ready.sort((a, b) => a.bt - b.bt || a.at - b.at || a.origIdx - b.origIdx);
    const p = ready[0];

    const start = currentTime;
    currentTime += p.bt;
    const ct = currentTime;
    const tat = ct - p.at;
    const wt = tat - p.bt;

    p.completed = true;
    completedCount++;

    sjfGantt.push({ id: p.id, start, end: ct, duration: p.bt });
    scheduleTable.push({ id: p.id, at: p.at, bt: p.bt, ct, tat, wt });
  }

  const totalTAT = scheduleTable.reduce((acc, c) => acc + c.tat, 0);
  const totalWT = scheduleTable.reduce((acc, c) => acc + c.wt, 0);

  return {
    avgTAT: scheduleTable.length ? (totalTAT / scheduleTable.length).toFixed(2) : 0,
    avgWT: scheduleTable.length ? (totalWT / scheduleTable.length).toFixed(2) : 0,
    totalDuration: currentTime,
    sjfGantt
  };
}

// API Route
app.post('/api/schedule', (req, res) => {
  const { processes, cores } = req.body;
  if (!Array.isArray(processes) || processes.length === 0) {
    return res.status(400).json({ error: 'Process list cannot be empty' });
  }

  const fcfsResult = computeFCFS(processes, cores || 1);
  const sjfResult = computeSJF(processes);

  res.json({
    ...fcfsResult,
    benchmark: {
      sjfAvgTAT: sjfResult.avgTAT,
      sjfAvgWT: sjfResult.avgWT,
      sjfTotalDuration: sjfResult.totalDuration,
      sjfGantt: sjfResult.sjfGantt,
      tatDiff: (fcfsResult.summary.avgTAT - sjfResult.avgTAT).toFixed(2),
      wtDiff: (fcfsResult.summary.avgWT - sjfResult.avgWT).toFixed(2)
    }
  });
});

app.listen(PORT, () => {
  console.log(`La Bella Espresso FCFS Simulator running at http://localhost:${PORT}`);
});