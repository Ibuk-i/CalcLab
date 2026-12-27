import React, { useMemo, useState } from 'react';
import { Coins, Dices, RotateCcw } from 'lucide-react';
import { formatNum } from '../engine/mathEngine';

/* -------------------------------------------------------------------------- */
/*                            16: Math Box Panel                              */
/* -------------------------------------------------------------------------- */

type CoinFace = 'H' | 'T';

const ROLL_PRESETS = [1, 5, 10, 50];

const clampInt = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.trunc(value)));
};

export const MathBoxPanel: React.FC = () => {
  const [tab, setTab] = useState<'DICE' | 'COIN'>('DICE');

  // Dice state
  const [diceCount, setDiceCount] = useState(2);
  const [rollTimes, setRollTimes] = useState(1);
  const [lastDiceRolls, setLastDiceRolls] = useState<number[][]>([]);
  const [diceFaceCounts, setDiceFaceCounts] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [diceTotalRolled, setDiceTotalRolled] = useState(0);
  const [diceSumTotal, setDiceSumTotal] = useState(0);

  // Coin state
  const [coinCount, setCoinCount] = useState(1);
  const [tossTimes, setTossTimes] = useState(1);
  const [lastCoinTosses, setLastCoinTosses] = useState<CoinFace[][]>([]);
  const [heads, setHeads] = useState(0);
  const [tails, setTails] = useState(0);

  const diceTrials = diceTotalRolled / Math.max(1, diceCount);

  const lastDice = lastDiceRolls[lastDiceRolls.length - 1] ?? [];
  const lastCoins = lastCoinTosses[lastCoinTosses.length - 1] ?? [];

  const diceMaxFaceCount = useMemo(() => Math.max(1, ...diceFaceCounts), [diceFaceCounts]);

  const runDice = () => {
    const times = clampInt(rollTimes, 1, 500);
    const count = clampInt(diceCount, 1, 3);
    const batches: number[][] = [];
    const nextCounts = [...diceFaceCounts];
    let nextTotal = diceTotalRolled;
    let nextSumTotal = diceSumTotal;

    for (let t = 0; t < times; t++) {
      const roll = Array.from({ length: count }, () => Math.floor(Math.random() * 6) + 1);
      batches.push(roll);
      for (const v of roll) {
        nextCounts[v - 1] += 1;
        nextTotal += 1;
        nextSumTotal += v;
      }
    }

    setLastDiceRolls(batches);
    setDiceFaceCounts(nextCounts);
    setDiceTotalRolled(nextTotal);
    setDiceSumTotal(nextSumTotal);
  };

  const runCoin = () => {
    const times = clampInt(tossTimes, 1, 500);
    const count = clampInt(coinCount, 1, 3);
    const batches: CoinFace[][] = [];
    let nextHeads = heads;
    let nextTails = tails;

    for (let t = 0; t < times; t++) {
      const toss = Array.from({ length: count }, () => (Math.random() < 0.5 ? 'H' : 'T') as CoinFace);
      batches.push(toss);
      for (const c of toss) {
        if (c === 'H') nextHeads += 1;
        else nextTails += 1;
      }
    }

    setLastCoinTosses(batches);
    setHeads(nextHeads);
    setTails(nextTails);
  };

  const resetDice = () => {
    setLastDiceRolls([]);
    setDiceFaceCounts([0, 0, 0, 0, 0, 0]);
    setDiceTotalRolled(0);
    setDiceSumTotal(0);
  };

  const resetCoin = () => {
    setLastCoinTosses([]);
    setHeads(0);
    setTails(0);
  };

  const totalCoins = heads + tails;
  const headsPct = totalCoins ? (heads / totalCoins) * 100 : 0;
  const tailsPct = totalCoins ? (tails / totalCoins) * 100 : 0;

  return (
    <div className="space-y-2 text-xs font-mono">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab('DICE')}
            className={`flex items-center gap-1 px-2 py-1 rounded cursor-pointer ${
              tab === 'DICE'
                ? 'bg-lab-action-hover/25 text-lab-soft border border-lab-ink/50'
                : 'bg-lab-deep/60 text-lab-ink border border-transparent'
            }`}
          >
            <Dices className="w-3.5 h-3.5" /> Dice Roll
          </button>
          <button
            type="button"
            onClick={() => setTab('COIN')}
            className={`flex items-center gap-1 px-2 py-1 rounded cursor-pointer ${
              tab === 'COIN'
                ? 'bg-lab-accent/20 text-lab-soft border border-lab-accent/50'
                : 'bg-lab-deep/60 text-lab-ink border border-transparent'
            }`}
          >
            <Coins className="w-3.5 h-3.5" /> Coin Toss
          </button>
        </div>

        <button
          type="button"
          onClick={tab === 'DICE' ? resetDice : resetCoin}
          className="flex items-center gap-1 px-2 py-1 rounded bg-lab-frame/70 hover:bg-lab-border/80 text-lab-soft border border-lab-border/50 cursor-pointer"
          title="Reset stats"
        >
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      {tab === 'DICE' ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="text-[10px] text-lab-ink">Dice (1–3)</div>
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setDiceCount(n)}
                    className={`px-2 py-1 rounded text-[11px] cursor-pointer border ${
                      diceCount === n
                        ? 'bg-lab-action/40 text-lab-light border-lab-ink/50'
                        : 'bg-lab-deep/60 text-lab-ink border-lab-deep/40'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] text-lab-ink">Rolls</div>
              <div className="flex items-center gap-1 flex-wrap">
                {ROLL_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRollTimes(n)}
                    className={`px-1.5 py-1 rounded text-[10px] cursor-pointer border ${
                      rollTimes === n
                        ? 'bg-lab-action/35 text-lab-light border-lab-ink/50'
                        : 'bg-lab-deep/60 text-lab-ink border-lab-deep/40'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={rollTimes}
                  onChange={(e) => setRollTimes(clampInt(Number(e.target.value) || 1, 1, 500))}
                  className="w-14 px-1.5 py-1 rounded bg-lab-deep/70 border border-lab-border/60 text-lab-soft text-[10px] outline-none"
                  title="Custom number of rolls (1-500)"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={runDice}
            className="w-full py-1.5 rounded bg-lab-action/35 hover:bg-lab-action/50 text-lab-light border border-lab-ink/50 font-bold cursor-pointer"
          >
            Roll {diceCount} {diceCount === 1 ? 'Die' : 'Dice'} × {clampInt(rollTimes, 1, 500)}
          </button>

          <div className="rounded-lg border border-lab-deep/50 bg-lab-deep/25 p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-lab-ink">
              <span>Last result</span>
              {lastDiceRolls.length > 1 && <span className="text-lab-muted">showing last of {lastDiceRolls.length} rolls</span>}
            </div>
            {lastDice.length > 0 ? (
              <div className="flex items-center justify-center gap-2 py-1">
                {lastDice.map((r, i) => (
                  <div
                    key={`${i}-${r}-${diceTotalRolled}`}
                    className="w-9 h-9 rounded-lg bg-lab-bar border border-lab-ink/60 flex items-center justify-center text-base font-bold text-lab-soft shadow-inner"
                  >
                    {r}
                  </div>
                ))}
                <span className="text-lab-ink ml-1">Sum = {lastDice.reduce((a, b) => a + b, 0)}</span>
              </div>
            ) : (
              <div className="text-center text-lab-muted py-2">No rolls yet.</div>
            )}
          </div>

          <div className="rounded-lg border border-lab-deep/50 bg-lab-deep p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-lab-ink font-semibold">Frequency summary (faces 1–6)</span>
              <span className="text-lab-muted">
                Trials: {formatNum(diceTrials, 0)} · Dice: {diceTotalRolled}
              </span>
            </div>
            <div className="space-y-1">
              {[1, 2, 3, 4, 5, 6].map((face) => {
                const count = diceFaceCounts[face - 1];
                const pct = diceTotalRolled ? (count / diceTotalRolled) * 100 : 0;
                return (
                  <div key={face} className="grid grid-cols-[18px_1fr_44px_52px] items-center gap-1.5">
                    <span className="text-lab-soft">{face}</span>
                    <div className="h-2 rounded bg-lab-deep/80 border border-lab-deep/50 overflow-hidden">
                      <div
                        className="h-full bg-lab-action-hover/70"
                        style={{ width: `${(count / diceMaxFaceCount) * 100}%` }}
                      />
                    </div>
                    <span className="text-right text-lab-soft">{count}</span>
                    <span className="text-right text-lab-ink">{formatNum(pct, 2)}%</span>
                  </div>
                );
              })}
            </div>
            <div className="text-[10px] text-lab-muted pt-1 border-t border-lab-deep/40">
              Mean die value: {diceTotalRolled ? formatNum(diceSumTotal / diceTotalRolled, 4) : '—'}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="text-[10px] text-lab-accent">Coins (1–3)</div>
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCoinCount(n)}
                    className={`px-2 py-1 rounded text-[11px] cursor-pointer border ${
                      coinCount === n
                        ? 'bg-lab-accent/35 text-lab-light border-lab-accent/50'
                        : 'bg-lab-deep/60 text-lab-ink border-lab-deep/40'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] text-lab-accent">Tosses</div>
              <div className="flex items-center gap-1 flex-wrap">
                {ROLL_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTossTimes(n)}
                    className={`px-1.5 py-1 rounded text-[10px] cursor-pointer border ${
                      tossTimes === n
                        ? 'bg-lab-accent/30 text-lab-light border-lab-accent/50'
                        : 'bg-lab-deep/60 text-lab-ink border-lab-deep/40'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={tossTimes}
                  onChange={(e) => setTossTimes(clampInt(Number(e.target.value) || 1, 1, 500))}
                  className="w-14 px-1.5 py-1 rounded bg-lab-deep/70 border border-lab-border/60 text-lab-soft text-[10px] outline-none"
                  title="Custom number of tosses (1-500)"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={runCoin}
            className="w-full py-1.5 rounded bg-lab-accent/30 hover:bg-lab-accent/45 text-lab-light border border-lab-accent/50 font-bold cursor-pointer"
          >
            Toss {coinCount} {coinCount === 1 ? 'Coin' : 'Coins'} × {clampInt(tossTimes, 1, 500)}
          </button>

          <div className="rounded-lg border border-lab-border/40 bg-lab-deep/10 p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-lab-accent">
              <span>Last result</span>
              {lastCoinTosses.length > 1 && <span className="text-lab-muted">showing last of {lastCoinTosses.length} tosses</span>}
            </div>
            {lastCoins.length > 0 ? (
              <div className="flex items-center justify-center gap-2 py-1">
                {lastCoins.map((c, i) => (
                  <div
                    key={`${i}-${c}-${totalCoins}`}
                    className={`w-9 h-9 rounded-full border flex items-center justify-center text-sm font-bold ${
                      c === 'H'
                        ? 'bg-lab-accent/20 border-lab-accent text-lab-soft'
                        : 'bg-lab-frame border-lab-border text-lab-soft'
                    }`}
                  >
                    {c}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center text-lab-muted py-2">No tosses yet.</div>
            )}
          </div>

          <div className="rounded-lg border border-lab-deep/50 bg-lab-deep p-2 space-y-2">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-lab-ink font-semibold">Coin toss summary</span>
              <span className="text-lab-muted">Total flips: {totalCoins}</span>
            </div>

            <div className="space-y-1.5">
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-lab-soft">Heads</span>
                  <span className="text-lab-light">{heads} <span className="text-lab-accent">({formatNum(headsPct, 2)}%)</span></span>
                </div>
                <div className="h-2 rounded bg-lab-deep/80 border border-lab-deep/50 overflow-hidden">
                  <div className="h-full bg-lab-accent/70" style={{ width: `${headsPct}%` }} />
                </div>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-lab-soft">Tails</span>
                  <span className="text-lab-light">{tails} <span className="text-lab-muted">({formatNum(tailsPct, 2)}%)</span></span>
                </div>
                <div className="h-2 rounded bg-lab-deep/80 border border-lab-deep/50 overflow-hidden">
                  <div className="h-full bg-lab-muted/70" style={{ width: `${tailsPct}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
