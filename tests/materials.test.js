import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYoutubeUrl, createYoutubeImporter } from '../server/youtube.js';
const id = 'aircAruvnKk';
test('normalizes single-video YouTube links and rejects lookalike hosts and invalid IDs', () => {
  for (const url of [
    `https://youtu.be/${id}?si=abc`,
    `https://www.youtube.com/watch?v=${id}&list=abc`,
    `https://m.youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}`,
  ]) {
    assert.deepEqual(parseYoutubeUrl(url), {
      videoId: id,
      sourceUrl: `https://www.youtube.com/watch?v=${id}`,
    });
  }
  for (const url of [
    'https://youtube.com.evil.example/watch?v=' + id,
    'http://127.0.0.1/watch?v=' + id,
    'https://www.youtube.com/playlist?list=x',
    'https://www.youtube.com/watch?v=short',
    'javascript:alert(1)',
    'https://user:pass@youtube.com/watch?v=' + id,
  ])
    assert.throws(() => parseYoutubeUrl(url), /YouTube/);
});
test('imports actual caption text with source metadata instead of treating a URL as content', async () => {
  let called;
  const importer = createYoutubeImporter({
    fetchTranscriptImpl: async (videoId) => {
      called = videoId;
      return [
        { text: 'An equation preserves equality.', lang: 'en' },
        { text: 'Apply the same operation on both sides.', lang: 'en' },
      ];
    },
  });
  const source = await importer({
    url: `https://youtu.be/${id}`,
    title: 'Equation lesson',
  });
  assert.equal(called, id);
  assert.equal(source.name, 'Equation lesson');
  assert.equal(source.kind, 'youtube');
  assert.equal(source.videoId, id);
  assert.equal(source.language, 'en');
  assert.equal(
    source.text,
    'An equation preserves equality.\nApply the same operation on both sides.',
  );
});
test('empty captions and provider failures offer a paste fallback, with bounded timeout', async () => {
  for (const fetchTranscriptImpl of [
    async () => [],
    async () => {
      throw new Error('Upstream internals');
    },
  ]) {
    const importer = createYoutubeImporter({ fetchTranscriptImpl });
    await assert.rejects(
      () => importer({ url: `https://youtu.be/${id}` }),
      (e) =>
        e.status === 422 &&
        /paste/i.test(e.message) &&
        !e.message.includes('internals'),
    );
  }
  const importer = createYoutubeImporter({
    fetchTranscriptImpl: () => new Promise(() => {}),
    timeoutMs: 10,
  });
  await assert.rejects(
    () => importer({ url: `https://youtu.be/${id}` }),
    (e) => e.status === 504 && /timed out/i.test(e.message),
  );
});
test('caption fetches cannot redirect to arbitrary destinations', async () => {
  let requests = 0;
  const importer = createYoutubeImporter({
    fetchImpl: async () => {
      requests++;
      throw new Error('network must not be called');
    },
    fetchTranscriptImpl: async (_id, config) => {
      await config.fetch('http://127.0.0.1/private');
      return [];
    },
  });
  await assert.rejects(() => importer({ url: `https://youtu.be/${id}` }));
  assert.equal(requests, 0);
});
test('prefers English captions and falls back to another available language', async () => {
  const { YoutubeTranscriptNotAvailableLanguageError } =
    await import('youtube-transcript');
  const languages = [];
  const importer = createYoutubeImporter({
    fetchTranscriptImpl: async (videoId, config) => {
      languages.push(config.lang);
      if (config.lang === 'en')
        throw new YoutubeTranscriptNotAvailableLanguageError(
          'en',
          ['es'],
          videoId,
        );
      return [
        {
          text: 'Una ecuación conserva la igualdad en ambos lados.',
          lang: 'es',
        },
      ];
    },
  });
  const source = await importer({ url: `https://youtu.be/${id}` });
  assert.deepEqual(languages, ['en', undefined]);
  assert.equal(source.language, 'es');
});
