/**
 * Akari / Light Up Procedural Puzzle Generator
 * Generates unique-solution puzzles offline with Nikoli-style rotational symmetry,
 * geometric wall motifs, and balanced clue distributions.
 */

class AkariGenerator {
  static seededRng(seed) {
    let s = Math.abs(seed) % 2147483647;
    if (s === 0) s = 1;
    return function() {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  static getSeedForDate(dateStr) {
    // dateStr: "YYYY-MM-DD"
    let h = 79;
    for (let i = 0; i < dateStr.length; i++) {
      h = (Math.imul(31, h) + dateStr.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  static generate(width, height, difficulty = 'easy', seed = null) {
    const rng = seed !== null && seed !== undefined ? this.seededRng(seed) : Math.random;

    const area = width * height;
    const wallRatio = width <= 7 ? 0.21 : (width <= 10 ? 0.22 : (width <= 14 ? 0.225 : 0.215));
    const targetWalls = Math.floor(area * wallRatio);
    const maxAttempts = 50;

    const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];

    // Nikoli-inspired geometric motifs (bars, diagonal stairsteps, L-corners, pillars)
    const motifs = [
      [[0, 0]],
      [[0, 0], [0, 1]],
      [[0, 0], [1, 0]],
      [[0, 0], [1, 1]],
      [[0, 0], [1, -1]],
      [[0, 0], [1, 0], [0, 1]],
      [[0, 0], [0, 1], [1, 1]],
      [[0, 0], [1, 1], [2, 2]],
      [[0, 0], [0, 1], [0, 2]],
      [[0, 0], [1, 0], [2, 0]]
    ];

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const grid = Array.from({ length: height }, () => Array(width).fill(-1));
      let currentWalls = 0;

      // 1a. Place symmetric Nikoli motifs first so walls form clean architectural clusters & diagonals
      const motifTarget = Math.floor(targetWalls * (width >= 14 ? 0.72 : 0.60));
      let tries = 0;
      const maxWallTries = targetWalls * 8;
      const motifPoolLen = width <= 7 ? 5 : motifs.length;

      while (currentWalls < motifTarget && tries < targetWalls * 5) {
        tries++;
        const r = Math.floor(rng() * height);
        const c = Math.floor(rng() * width);
        const m = motifs[Math.floor(rng() * motifPoolLen)];
        const cellsToAdd = [];
        let ok = true;

        for (let k = 0; k < m.length; k++) {
          const mr = r + m[k][0];
          const mc = c + m[k][1];
          if (mr < 0 || mr >= height || mc < 0 || mc >= width) {
            ok = false;
            break;
          }
          const sr = height - 1 - mr;
          const sc = width - 1 - mc;
          if (grid[mr][mc] !== -1 || grid[sr][sc] !== -1) {
            ok = false;
            break;
          }
          cellsToAdd.push([mr, mc], [sr, sc]);
        }
        if (!ok) continue;

        for (let k = 0; k < cellsToAdd.length; k++) {
          const pr = cellsToAdd[k][0];
          const pc = cellsToAdd[k][1];
          if (grid[pr][pc] === -1) {
            grid[pr][pc] = -2;
            currentWalls++;
          }
        }
      }

      // 1b. Gentle corridor breaking only for very long hallways (8-11+ cells)
      if (width >= 10) {
        for (let r = 0; r < Math.ceil(height / 2); r++) {
          let run = 0;
          for (let c = 0; c < width; c++) {
            if (grid[r][c] === -1) run++;
            else run = 0;
            if ((run >= 8 && rng() < 0.45) || run >= 11) {
              const sr = height - 1 - r;
              const sc = width - 1 - c;
              if (grid[r][c] === -1 && grid[sr][sc] === -1) {
                grid[r][c] = -2;
                grid[sr][sc] = -2;
                currentWalls += (r === sr && c === sc) ? 1 : 2;
              }
              run = 0;
            }
          }
        }
        for (let c = 0; c < Math.ceil(width / 2); c++) {
          let run = 0;
          for (let r = 0; r < height; r++) {
            if (grid[r][c] === -1) run++;
            else run = 0;
            if ((run >= 8 && rng() < 0.45) || run >= 11) {
              const sr = height - 1 - r;
              const sc = width - 1 - c;
              if (grid[r][c] === -1 && grid[sr][sc] === -1) {
                grid[r][c] = -2;
                grid[sr][sc] = -2;
                currentWalls += (r === sr && c === sc) ? 1 : 2;
              }
              run = 0;
            }
          }
        }
      }

      // 1c. Top up to targetWalls with symmetric pillars
      while (currentWalls < targetWalls && tries < maxWallTries) {
        tries++;
        const r = Math.floor(rng() * height);
        const c = Math.floor(rng() * width);
        const sr = height - 1 - r;
        const sc = width - 1 - c;

        if (grid[r][c] === -1 && grid[sr][sc] === -1) {
          grid[r][c] = -2;
          grid[sr][sc] = -2;
          currentWalls += (r === sr && c === sc) ? 1 : 2;
        }
      }

      // 2. Balanced bulb placement with intentional 0-clue anchor zones
      const whiteCells = [];
      const adjWallScore = new Int8Array(area);
      const wallList = [];

      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          if (grid[r][c] === -1) {
            const idx = r * width + c;
            whiteCells.push(idx);
            let aw = 0;
            for (let d = 0; d < 4; d++) {
              const nr = r + dirs[d][0], nc = c + dirs[d][1];
              if (nr >= 0 && nr < height && nc >= 0 && nc < width && grid[nr][nc] === -2) aw++;
            }
            adjWallScore[idx] = aw;
          } else {
            wallList.push([r, c]);
          }
        }
      }

      const losMap = {};
      for (let i = 0; i < whiteCells.length; i++) {
        const idx = whiteCells[i];
        const wr = Math.floor(idx / width), wc = idx % width;
        const los = [idx];
        for (let d = 0; d < 4; d++) {
          let nr = wr + dirs[d][0], nc = wc + dirs[d][1];
          while (nr >= 0 && nr < height && nc >= 0 && nc < width && grid[nr][nc] === -1) {
            los.push(nr * width + nc);
            nr += dirs[d][0];
            nc += dirs[d][1];
          }
        }
        losMap[idx] = los;
      }

      // Reserve ~8% of eligible walls as 0-clue anchor candidates so boards start with natural 0s
      const forbidden = new Set();
      for (let i = wallList.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [wallList[i], wallList[j]] = [wallList[j], wallList[i]];
      }

      const zeroGoal = Math.floor(wallList.length * 0.08);
      let zeroSeeded = 0;
      for (let i = 0; i < wallList.length && zeroSeeded < zeroGoal; i++) {
        const wr = wallList[i][0], wc = wallList[i][1];
        const neigh = [];
        let canZero = true;
        for (let d = 0; d < 4; d++) {
          const nr = wr + dirs[d][0], nc = wc + dirs[d][1];
          if (nr >= 0 && nr < height && nc >= 0 && nc < width && grid[nr][nc] === -1) {
            const nidx = nr * width + nc;
            let alt = 0;
            for (let q = 0; q < losMap[nidx].length; q++) {
              const candIdx = losMap[nidx][q];
              if (candIdx !== nidx && !forbidden.has(candIdx)) alt++;
            }
            if (alt < 2) {
              canZero = false;
              break;
            }
            neigh.push(nidx);
          }
        }
        if (canZero && neigh.length >= 2) {
          for (let q = 0; q < neigh.length; q++) forbidden.add(neigh[q]);
          zeroSeeded++;
        }
      }

      // Shuffle white cells for variety, then satisfy most constrained cells first
      for (let i = whiteCells.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [whiteCells[i], whiteCells[j]] = [whiteCells[j], whiteCells[i]];
      }
      whiteCells.sort((a, b) => losMap[a].length - losMap[b].length);

      const bulbs = new Set();
      const lit = new Set();
      let stuck = false;

      for (let i = 0; i < whiteCells.length; i++) {
        const targetCell = whiteCells[i];
        if (lit.has(targetCell)) continue;

        let cand = losMap[targetCell].filter(k => !forbidden.has(k));
        if (cand.length === 0) {
          // Allow overriding a reserved 0-zone neighbor if needed to guarantee illumination
          cand = losMap[targetCell].filter(k => {
            for (let q = 0; q < losMap[k].length; q++) {
              if (bulbs.has(losMap[k][q])) return false;
            }
            return true;
          });
          if (cand.length === 0) {
            stuck = true;
            break;
          }
        }

        cand.sort((a, b) => (adjWallScore[b] * 2.4 - losMap[b].length * 0.15) - (adjWallScore[a] * 2.4 - losMap[a].length * 0.15));

        const chosen = cand[Math.floor(rng() * Math.min(2, cand.length))];
        bulbs.add(chosen);
        for (const k of losMap[chosen]) {
          lit.add(k);
          forbidden.add(k);
        }
      }

      if (stuck || lit.size !== whiteCells.length) continue;

      // 3. Assign initial clues to black cells
      const bulbCoords = new Set();
      bulbs.forEach(b => bulbCoords.add(`${Math.floor(b / width)},${b % width}`));

      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          if (grid[r][c] === -2) {
            let adj = 0;
            for (let d = 0; d < 4; d++) {
              if (bulbCoords.has(`${r + dirs[d][0]},${c + dirs[d][1]}`)) adj++;
            }
            grid[r][c] = adj;
          }
        }
      }

      const allLitByBulbs = () => {
        const litSet = new Set();
        for (const b of bulbs) {
          const br = Math.floor(b / width), bc = b % width;
          if (grid[br][bc] !== -1) return false;
          litSet.add(b);
          for (let d = 0; d < 4; d++) {
            let nr = br + dirs[d][0], nc = bc + dirs[d][1];
            while (nr >= 0 && nr < height && nc >= 0 && nc < width && grid[nr][nc] === -1) {
              litSet.add(nr * width + nc);
              nr += dirs[d][0];
              nc += dirs[d][1];
            }
          }
        }
        for (let r = 0; r < height; r++) {
          for (let c = 0; c < width; c++) {
            if (grid[r][c] === -1 && !litSet.has(r * width + c)) return false;
          }
        }
        return true;
      };

      // 4. Resolve undetermined regions using fast propagation so the board is cleanly human-solvable
      let solver;
      const maxRounds = area >= 600 ? 16 : 10;
      const maxFixesPerRound = area >= 600 ? 4 : 2;

      for (let round = 0; round < maxRounds; round++) {
        solver = new AkariSolver(width, height, grid);
        solver._initFastStructures();
        const st = new Int8Array(area);
        st.fill(-2);
        for (let i = 0; i < solver.whiteIndices.length; i++) st[solver.whiteIndices[i]] = -1;
        const prop = solver.fastPropagate(st);
        if (!prop) break;

        const undetBulbs = [];
        for (const b of bulbs) {
          if (prop[b] === -1) undetBulbs.push({ r: Math.floor(b / width), c: b % width });
        }
        if (undetBulbs.length === 0) break;

        const fixedCenters = [];
        let fixedCount = 0;

        for (const u of undetBulbs) {
          const br = u.r, bc = u.c;
          if (fixedCenters.some(p => Math.abs(p.r - br) + Math.abs(p.c - bc) < 4)) continue;

          for (let d = 0; d < 4; d++) {
            const wr = br + dirs[d][0], wc = bc + dirs[d][1];
            const swr = height - 1 - wr, swc = width - 1 - wc;
            if (wr >= 0 && wr < height && wc >= 0 && wc < width &&
                grid[wr][wc] === -1 && grid[swr][swc] === -1 &&
                !bulbCoords.has(`${wr},${wc}`) && !bulbCoords.has(`${swr},${swc}`)) {
              let c1 = 0, c2 = 0;
              for (let dd = 0; dd < 4; dd++) {
                if (bulbCoords.has(`${wr + dirs[dd][0]},${wc + dirs[dd][1]}`)) c1++;
                if (bulbCoords.has(`${swr + dirs[dd][0]},${swc + dirs[dd][1]}`)) c2++;
              }
              grid[wr][wc] = c1;
              grid[swr][swc] = c2;
              if (allLitByBulbs()) {
                fixedCenters.push({ r: br, c: bc }, { r: height - 1 - br, c: width - 1 - bc });
                fixedCount++;
                break;
              } else {
                grid[wr][wc] = -1;
                grid[swr][swc] = -1;
              }
            }
          }
          if (fixedCount >= maxFixesPerRound) break;
        }
        if (fixedCount === 0) break;
      }

      // Unnumber interior walls surrounded by 4 walls
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          if (grid[r][c] >= 0) {
            let adjW = 0;
            for (let d = 0; d < 4; d++) {
              const nr = r + dirs[d][0], nc = c + dirs[d][1];
              if (nr >= 0 && nr < height && nc >= 0 && nc < width && grid[nr][nc] === -1) adjW++;
            }
            if (adjW === 0) grid[r][c] = -2;
          }
        }
      }

      const maxPruneNodes = difficulty === 'easy' ? 4 : (difficulty === 'normal' ? 10 : 28);
      solver = new AkariSolver(width, height, grid);
      solver._initFastStructures();
      const sols = solver.solve(2, maxPruneNodes);
      if (sols.length !== 1) continue;

      // 5. Prune clues with balanced retention (~25-30% 0s, ~38-42% 1s, ~20-25% 2s, ~9-13% 3/4s)
      const clueIndices = solver.clues.map((_, i) => i);
      const priorityWeight = (val) => {
        if (val === 0) return 0.90;
        if (val === 1) return 0.65;
        if (val === 2) return 0.50;
        return 1.80;
      };
      const clueOrderNoise = clueIndices.map(() => rng() * 1.35);
      clueIndices.sort((a, b) => (priorityWeight(solver.clues[a].clue) + clueOrderNoise[a]) - (priorityWeight(solver.clues[b].clue) + clueOrderNoise[b]));

      const pruneRatio = difficulty === 'hard' ? 0.76 : (difficulty === 'normal' ? 0.68 : 0.65);
      const pruneTarget = Math.floor(clueIndices.length * pruneRatio);
      const maxTests = area >= 1200 ? Math.min(280, clueIndices.length) : clueIndices.length;
      let pruned = 0;

      for (let i = 0; i < maxTests && pruned < pruneTarget; i++) {
        const cObj = solver.clues[clueIndices[i]];
        cObj.active = false;
        if (solver.solve(2, maxPruneNodes).length === 1) {
          grid[cObj.r][cObj.c] = -2;
          pruned++;
        } else {
          cObj.active = true;
        }
      }

      const task = AkariSolver.encodeTask(grid, width, height);
      return {
        width,
        height,
        difficulty,
        task,
        grid
      };
    }

    return null;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AkariGenerator;
} else {
  window.AkariGenerator = AkariGenerator;
}
