import { boosters, boostDurationMs } from '../src/catalog.js';

export function extendBoost(player, key, quantity, now, orderId) {
  const queues = player.boostQueue ??= {};
  const active = (queues[key] ?? []).filter(grant => grant.end > now);
  const start = active.at(-1)?.end ?? now;
  const end = start + quantity * boostDurationMs;
  active.push({ start, end, ...(orderId ? { orderId } : {}) });
  queues[key] = active;
  return end;
}

export function boostEnds(player) {
  return Object.fromEntries(boosters.map(({ key }) => [key, player.boostQueue?.[key]?.at(-1)?.end ?? 0]));
}

export function revokeBoost(player, key, orderId, now) {
  const queue = player.boostQueue?.[key];
  const index = queue?.findIndex(grant => grant.orderId === orderId) ?? -1;
  if (index < 0 || queue[index].end <= now) return;
  const unused = queue[index].end - Math.max(now, queue[index].start);
  queue.splice(index, 1);
  for (const grant of queue.slice(index)) {
    grant.start -= unused;
    grant.end -= unused;
  }
}
