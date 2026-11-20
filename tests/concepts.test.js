import test from 'node:test';
import assert from 'node:assert/strict';
import { splitSource, mapSourceConcepts } from '../server/concepts.js';
test('sections cover every character of a long Unicode source with bounded UTF-8 requests', () => {
  const text =
    'Equations preserve equality. 🧠 学习\n'.repeat(5000) +
    'FINAL_SECTION_MARKER';
  const chunks = splitSource(text);
  assert.ok(chunks.length > 1);
  let assembled = '',
    cursor = 0;
  for (const chunk of chunks) {
    assert.ok(Buffer.byteLength(chunk.text) <= 20000);
    assert.ok(chunk.offset <= cursor);
    assert.equal(chunk.text.includes('\ufffd'), false);
    assembled += chunk.text.slice(cursor - chunk.offset);
    cursor = chunk.offset + chunk.text.length;
  }
  assert.equal(assembled, text);
});
test('concept mapping reads the end of a lecture and reuses cached sections', async () => {
  const materials = [
    {
      id: 'lecture',
      name: 'Long lecture',
      text:
        'Initial lecture material. '.repeat(6000) +
        ' FINAL_SECTION_MARKER photosynthesis.',
    },
  ];
  const cache = {};
  let calls = 0;
  const extract = async (payload) => {
    calls++;
    assert.ok(Buffer.byteLength(JSON.stringify(payload)) < 26000);
    return {
      concepts: [
        {
          name: JSON.stringify(payload).includes('FINAL_SECTION_MARKER')
            ? 'Photosynthesis'
            : 'Initial topic',
          description: 'A test concept',
        },
      ],
    };
  };
  const first = await mapSourceConcepts(materials, { extract, cache });
  assert.ok(first.some((c) => c.name === 'Photosynthesis'));
  const before = calls;
  const second = await mapSourceConcepts(materials, { extract, cache });
  assert.deepEqual(second, first);
  assert.equal(calls, before);
});
test('failed mapping resumes from serialized checkpoints instead of rebilling completed sections', async () => {
  const materials = [
    {
      id: 'lecture',
      name: 'Lecture',
      text: 'A long lecture on equations and balance. '.repeat(3000),
    },
  ];
  let saved,
    firstCalls = 0;
  await assert.rejects(
    () =>
      mapSourceConcepts(materials, {
        cache: {},
        onProgress: async (_progress, cache) => {
          saved = JSON.parse(JSON.stringify(cache));
        },
        extract: async () => {
          firstCalls++;
          if (firstCalls === 3) throw new Error('Provider busy');
          return {
            concepts: [{ name: 'Equations', description: 'Solve equations' }],
          };
        },
      }),
    /Provider busy/,
  );
  assert.equal(Object.keys(saved.entries).length, 2);
  let resumedCalls = 0;
  const resumed = await mapSourceConcepts(materials, {
    cache: saved,
    extract: async () => {
      resumedCalls++;
      return {
        concepts: [{ name: 'Equations', description: 'Solve equations' }],
      };
    },
  });
  assert.ok(resumed.length > 0);
  assert.equal(resumedCalls, splitSource(materials[0].text).length - 2);
});
test('many section outlines are combined using bounded merge requests', async () => {
  const materials = [
    {
      id: 'lecture',
      name: 'Lecture',
      text: 'A substantive lecture section. '.repeat(20000),
    },
  ];
  let maps = 0,
    merges = 0;
  const result = await mapSourceConcepts(materials, {
    extract: async (payload, maxConcepts) => {
      assert.ok(Buffer.byteLength(JSON.stringify(payload)) < 26000);
      if (payload.sources) {
        maps++;
        return {
          concepts: Array.from({ length: 8 }, (_, i) => ({
            name: `Topic ${maps}-${i}`,
            description: 'A distinct topic',
          })),
        };
      }
      merges++;
      assert.equal(maxConcepts, 4);
      return { concepts: payload.concepts.slice(0, maxConcepts) };
    },
  });
  assert.ok(maps > 8);
  assert.ok(merges > 0);
  assert.ok(result.length <= 8);
});
test('repeated topic names preserve distinct subtopics from later lecture sections', async () => {
  let merges = 0;
  const result = await mapSourceConcepts(
    [
      {
        id: 'lecture',
        name: 'Biology lecture',
        text:
          'Early section about mitosis. '.repeat(2000) +
          'Later section about photosynthesis. '.repeat(500),
      },
    ],
    {
      extract: async (payload, maxConcepts) => {
        if (payload.sources)
          return {
            concepts: [
              {
                name: 'Cell biology',
                description: JSON.stringify(payload).includes('photosynthesis')
                  ? 'Photosynthesis captures light energy'
                  : 'Mitosis creates identical cells',
              },
            ],
          };
        merges++;
        assert.equal(maxConcepts, 1);
        return {
          concepts: [
            {
              name: 'Cell biology',
              description: payload.concepts
                .map((c) => c.description)
                .join('; '),
            },
          ],
        };
      },
    },
  );
  assert.equal(merges, 1);
  assert.equal(result.length, 1);
  assert.match(result[0].description, /Mitosis/);
  assert.match(result[0].description, /Photosynthesis/);
});
