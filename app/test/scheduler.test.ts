import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { EvalScheduler } from '../src/ui/scheduler.ts';

// A run that takes `cost` ms of a fake clock.
function setup(cost: number): { s: EvalScheduler; runs: () => number; advance(ms: number): void } {
  let clock = 0;
  let n = 0;
  mock.timers.enable({ apis: ['setTimeout'] });
  const s = new EvalScheduler(() => { n++; clock += cost; }, () => clock);
  return { s, runs: () => n, advance: (ms) => { clock += ms; mock.timers.tick(ms); } };
}

test('fast notebooks evaluate at once (D039)', () => {
  const { s, runs } = setup(10);
  s.request(); s.request();
  assert.equal(runs(), 2);
  mock.timers.reset();
});

test('a slow notebook waits 150 ms after the last request', () => {
  const { s, runs, advance } = setup(200);
  s.request(); // the first run is at once; it shows the notebook is slow
  assert.equal(runs(), 1);
  s.request(); advance(100); s.request(); advance(100); s.request();
  assert.equal(runs(), 1);
  advance(149);
  assert.equal(runs(), 1);
  advance(1);
  assert.equal(runs(), 2);
  mock.timers.reset();
});

test('flush runs a pending request; nothing pending, nothing runs', () => {
  const { s, runs, advance } = setup(200);
  s.request(); s.request();
  s.flush();
  assert.equal(runs(), 2);
  advance(500);
  assert.equal(runs(), 2);
  s.flush();
  assert.equal(runs(), 2);
  mock.timers.reset();
});
