import { createHash } from 'node:crypto';
const SECTION_BYTES = 20000;
const PAYLOAD_BYTES = 24000;
const hash = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
/** Overlap preserves words at boundaries. Offsets refer to the complete stored source. */
export function splitSource(text) {
  const sections = [];
  let start = 0;
  while (start < text.length) {
    let low = start + 1,
      high = Math.min(text.length, start + SECTION_BYTES),
      end = start;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (Buffer.byteLength(text.slice(start, mid), 'utf8') <= SECTION_BYTES) {
        end = mid;
        low = mid + 1;
      } else high = mid - 1;
    }
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    sections.push({ offset: start, text: text.slice(start, end) });
    if (end === text.length) break;
    start = Math.max(start + 1, end - 200);
    if (/[\uDC00-\uDFFF]/.test(text[start])) start--;
  }
  return sections;
}
function pack(items, field, maxItems = 32) {
  const groups = [];
  let group = [];
  for (const item of items) {
    if (
      group.length &&
      (group.length >= maxItems ||
        Buffer.byteLength(JSON.stringify({ [field]: [...group, item] })) >
          PAYLOAD_BYTES)
    ) {
      groups.push(group);
      group = [];
    }
    group.push(item);
  }
  if (group.length) groups.push(group);
  return groups;
}
function distinct(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = JSON.stringify([
      item.name.trim().toLowerCase(),
      item.description.trim(),
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function uniqueNames(items) {
  return new Set(items.map((item) => item.name.trim().toLowerCase())).size;
}
/** The caller persists cache at each progress checkpoint. No complete transcript enters an AI call. */
export async function mapSourceConcepts(
  materials,
  { extract, cache = {}, onProgress = async () => {} } = {},
) {
  cache.entries ??= {};
  const sections = materials.flatMap((m, i) =>
    splitSource(m.text).map((section) => ({
      materialId: m.id || String(i),
      name: m.name,
      ...section,
    })),
  );
  const groups = pack(sections, 'sources');
  if (!groups.length)
    throw new Error('Add readable course material before mapping concepts.');
  const report = async (progress) => {
    await onProgress(progress, cache);
  };
  await report({ phase: 'reading', completed: 0, total: groups.length });
  let candidates = [];
  for (let i = 0; i < groups.length; i++) {
    const payload = { sources: groups[i] };
    const key = hash({ version: 1, stage: 'map', payload });
    if (!cache.entries[key]) {
      const response = await extract(payload, 8);
      cache.entries[key] = response.concepts;
    }
    candidates.push(...cache.entries[key]);
    await report({ phase: 'reading', completed: i + 1, total: groups.length });
  }
  candidates = distinct(candidates);
  while (candidates.length > 8 || uniqueNames(candidates) < candidates.length) {
    const batches = pack(candidates, 'concepts');
    const merged = [];
    await report({ phase: 'organizing', completed: 0, total: batches.length });
    for (let i = 0; i < batches.length; i++) {
      if (
        batches[i].length <= 4 &&
        uniqueNames(batches[i]) === batches[i].length
      )
        merged.push(...batches[i]);
      else {
        const payload = { concepts: batches[i] };
        const maxConcepts = Math.min(4, uniqueNames(batches[i]));
        const key = hash({ version: 2, stage: 'merge', maxConcepts, payload });
        if (!cache.entries[key]) {
          const response = await extract(payload, maxConcepts);
          cache.entries[key] = response.concepts;
        }
        merged.push(...cache.entries[key]);
      }
      await report({
        phase: 'organizing',
        completed: i + 1,
        total: batches.length,
      });
    }
    candidates = distinct(merged);
  }
  await report({
    phase: 'ready',
    completed: groups.length,
    total: groups.length,
  });
  return candidates;
}
