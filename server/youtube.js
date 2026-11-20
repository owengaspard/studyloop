import {
  fetchTranscript,
  YoutubeTranscriptNotAvailableLanguageError,
} from 'youtube-transcript';
const fail = (status, message) => Object.assign(new Error(message), { status });
export function parseYoutubeUrl(value) {
  let url;
  try {
    url = new URL(String(value).trim());
  } catch {
    throw fail(400, 'Enter a valid YouTube video link.');
  }
  const hosts = [
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtu.be',
    'www.youtu.be',
  ];
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    !hosts.includes(url.hostname) ||
    url.username ||
    url.password ||
    url.port
  )
    throw fail(400, 'Enter a YouTube video link from youtube.com or youtu.be.');
  let videoId;
  if (url.hostname.endsWith('youtu.be')) videoId = url.pathname.split('/')[1];
  else if (url.pathname === '/watch') videoId = url.searchParams.get('v');
  else
    videoId = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)\/?$/)?.[1];
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId || ''))
    throw fail(
      400,
      'Enter a YouTube link to a single video, not a channel or playlist.',
    );
  return { videoId, sourceUrl: `https://www.youtube.com/watch?v=${videoId}` };
}
export function createYoutubeImporter({
  fetchTranscriptImpl = fetchTranscript,
  fetchImpl = fetch,
  timeoutMs = 20000,
} = {}) {
  return async ({ url, title = '' }) => {
    const { videoId, sourceUrl } = parseYoutubeUrl(url);
    const controller = new AbortController();
    let timer;
    // The library accepts a fetch override. Keep caption/page requests bounded and on YouTube.
    const boundedFetch = async (input, options = {}) => {
      const target = new URL(
        typeof input === 'string' ? input : input.url || String(input),
      );
      if (
        target.protocol !== 'https:' ||
        (target.hostname !== 'youtube.com' &&
          !target.hostname.endsWith('.youtube.com')) ||
        target.username ||
        target.password ||
        target.port
      )
        throw new Error('Unsupported caption destination');
      const response = await fetchImpl(target.toString(), {
        ...options,
        redirect: 'error',
        signal: controller.signal,
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error('YouTube refused the request');
      }
      const chunks = [];
      let size = 0;
      if (response.body) {
        const reader = response.body.getReader();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 32 * 1024 * 1024) {
              await reader.cancel();
              throw new Error('YouTube response too large');
            }
            chunks.push(value);
          }
        } finally {
          reader.releaseLock();
        }
      }
      return new Response(Buffer.concat(chunks), {
        status: response.status,
        headers: response.headers,
      });
    };
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(
            fail(
              504,
              'YouTube transcript import timed out. Try again or paste the transcript in Paste text.',
            ),
          );
        }, timeoutMs);
      });
      const captions = (async () => {
        try {
          return await fetchTranscriptImpl(videoId, {
            lang: 'en',
            fetch: boundedFetch,
          });
        } catch (error) {
          if (error instanceof YoutubeTranscriptNotAvailableLanguageError)
            return fetchTranscriptImpl(videoId, { fetch: boundedFetch });
          throw error;
        }
      })();
      const segments = await Promise.race([captions, timeout]);
      if (!Array.isArray(segments)) throw new Error('Invalid transcript');
      const text = segments
        .map((s) => (typeof s.text === 'string' ? s.text.trim() : ''))
        .filter(Boolean)
        .join('\n')
        .trim();
      if (text.length < 20) throw new Error('Empty or unreadable captions');
      return {
        name: title.trim() || `YouTube video (${videoId})`,
        text,
        kind: 'youtube',
        videoId,
        sourceUrl,
        language: segments.find((s) => s.lang)?.lang || null,
      };
    } catch (error) {
      if (error.status === 504) throw error;
      throw fail(
        422,
        'YouTube could not provide readable captions. Captions may be unavailable or access may be blocked. Try another video, or copy its transcript into Paste text.',
      );
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  };
}
