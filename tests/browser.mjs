import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { createDb } from '../server/db.js';
import { createAgent } from '../server/agent.js';
import { createYoutubeImporter } from '../server/youtube.js';
const db = createDb(':memory:');
const app = createApp({
  db,
  agent: createAgent({ key: '', model: '' }),
  importYoutube: createYoutubeImporter({
    fetchTranscriptImpl: async (id) => {
      if (id === 'bbbbbbbbbbb') throw new Error('Captions unavailable');
      return [
        {
          text: 'Mitosis creates genetically identical daughter cells. It preserves chromosome number. '.repeat(
            1000,
          ),
          lang: 'en',
        },
      ];
    },
  }),
});
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
app.use(express.static(dist));
app.get('/{*path}', (_req, res) => res.sendFile(`${dist}index.html`));
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
let browser;
let releaseMapping;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
  });
  page.setDefaultTimeout(10000);
  async function enterWork(text) {
    const field = page.getByLabel('Show your working');
    if (!(await field.isVisible())) {
      await page.locator('.work-details > summary').click();
    }
    await field.fill(text);
  }
  async function assertStudyContrast() {
    const failures = await page.evaluate(() => {
      const parse = (color) => {
        const n = color.match(/[\d.]+/g)?.map(Number) || [];
        return [n[0] || 0, n[1] || 0, n[2] || 0, n[3] ?? 1];
      };
      const composite = (fg, bg) =>
        fg
          .slice(0, 3)
          .map((v, i) => v * fg[3] + bg[i] * (1 - fg[3]))
          .concat(1);
      const background = (el) => {
        const chain = [];
        for (let n = el; n; n = n.parentElement) chain.unshift(n);
        return chain.reduce(
          (bg, n) => composite(parse(getComputedStyle(n).backgroundColor), bg),
          [255, 255, 255, 1],
        );
      };
      const light = (rgb) =>
        rgb
          .slice(0, 3)
          .map((v) => {
            v /= 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          })
          .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const selectors =
        '.practice-mode .topic-pill,.practice-mode .question-number,.study-progress-heading strong,.study-progress-heading>span,.practice-mode label,.draft-status,.feedback-essential,.feedback-next,.lesson-help>summary,.work-details>summary,.work-details>summary span,.practice-mode .hint-button,.practice-mode .dont-know,.practice-mode .primary,.question-context,.teaching-panel p,.teaching-panel h3,.teaching-example strong,.question-sources summary,.tutor-details>summary,.practice-mode footer>span,.practice-mode .header-welcome,.practice-mode .nav-item,.assistance-help';
      const failures = [...document.querySelectorAll(selectors)]
        .filter(
          (el) =>
            el.getClientRects().length &&
            el.textContent.trim() &&
            !el.closest('[disabled]'),
        )
        .flatMap((el) => {
          const cs = getComputedStyle(el),
            bg = background(el),
            fg = composite(parse(cs.color), bg);
          const a = light(fg),
            b = light(bg),
            ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          const large =
            parseFloat(cs.fontSize) >= 24 ||
            (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
          return ratio + 0.001 < (large ? 3 : 4.5)
            ? [
                {
                  text: el.textContent.trim().slice(0, 70),
                  ratio,
                  color: cs.color,
                  background: bg,
                },
              ]
            : [];
        });

      for (const el of document.querySelectorAll(
        '.practice-mode textarea[placeholder], .practice-mode input[placeholder]',
      )) {
        if (!el.getClientRects().length || el.value) continue;
        const bg = background(el),
          fg = composite(
            parse(getComputedStyle(el, '::placeholder').color),
            bg,
          );
        const x = light(fg),
          y = light(bg),
          ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
        if (ratio + 0.001 < 4.5) failures.push({ text: 'placeholder', ratio });
      }
      return failures;
    });
    assert.deepEqual(failures, [], 'Visible study text must meet AA contrast');
  }
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page
    .getByRole('heading', { name: 'Your courses', exact: true })
    .waitFor();
  await page.screenshot({
    path: fileURLToPath(
      new URL(
        '../work/screenshots/studyloop-dashboard-final.png',
        import.meta.url,
      ),
    ),
    fullPage: true,
  });
  const courseList = await page.request.get(
    new URL('/api/courses', page.url()).href,
  );
  const initialCourseId = (await courseList.json()).courses.find(
    (course) => course.name === 'Introductory algebra',
  ).id;
  const openAlgebra = async () => {
    await page
      .getByRole('button', { name: 'Open course: Introductory algebra' })
      .click();
    await page
      .getByRole('button', { name: 'General practice', exact: true })
      .click();
  };
  const home = () =>
    page.getByRole('button', { name: 'Home', exact: true }).click();
  const openDraftCourse = () =>
    page
      .getByRole('button', { name: 'Open course: Draft recovery course' })
      .click();
  assert.equal(
    await page
      .getByRole('button', { name: 'General practice', exact: true })
      .count(),
    0,
  );
  assert.equal(
    await page.getByRole('combobox', { name: 'Select course' }).count(),
    0,
  );
  await page.keyboard.press('Tab');
  assert.equal(
    await page
      .getByRole('link', { name: 'Skip to content', exact: true })
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await page.keyboard.press('Enter');
  assert.equal(
    await page
      .locator('#main-content')
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await openAlgebra();
  await page.getByRole('button', { name: 'Start practicing' }).waitFor();
  const mappingGate = new Promise((resolve) => {
    releaseMapping = resolve;
  });
  await page.route(`**/api/courses/${initialCourseId}`, async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      json: {
        ...data,
        indexing: {
          status: 'running',
          phase: 'reading',
          completed: 2,
          total: 12,
        },
      },
    });
  });
  await page.route(
    '**/api/courses/*/next',
    async (route) => {
      const response = await route.fetch();
      await mappingGate;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Start practicing' }).click();
  await page
    .getByRole('status')
    .getByText(/Reading lecture sections: 2 \/ 12/)
    .waitFor();
  releaseMapping();
  await page.getByLabel('Your answer', { exact: true }).waitFor();
  await page.unroute(`**/api/courses/${initialCourseId}`);

  // Drafts belong to the pending question and must survive navigation and failures.
  await page
    .getByLabel('Your answer', { exact: true })
    .fill('My unfinished answer');
  await enterWork('My unfinished reasoning 😃');
  const secondCourseResponse = await page.request.post(
    new URL('/api/courses', page.url()).href,
    { data: { name: 'Draft recovery course' } },
  );
  const secondCourse = await secondCourseResponse.json();
  await page.reload();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.route(
    `**/api/courses/${secondCourse.id}`,
    (route) => route.abort('failed'),
    { times: 1 },
  );
  await page
    .getByRole('button', { name: 'Open course: Draft recovery course' })
    .click();
  await page.getByRole('alert').waitFor();
  await page
    .getByRole('heading', { name: 'Your courses', exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByRole('button', { name: 'General practice', exact: true })
      .count(),
    0,
    'Failed navigation keeps course tools out of Home',
  );
  await page.getByRole('button', { name: 'Dismiss error' }).click();
  await openAlgebra();
  assert.equal(
    await page.getByLabel('Your answer', { exact: true }).inputValue(),
    'My unfinished answer',
  );
  await home();
  await openDraftCourse();
  await page.getByRole('button', { name: 'Open general materials' }).click();
  await page
    .getByRole('heading', { name: 'Course materials', exact: true })
    .waitFor();
  await page.reload();
  await page
    .getByRole('heading', { name: 'Draft recovery course', level: 1 })
    .waitFor();
  await page
    .getByRole('heading', { name: 'Course materials', exact: true })
    .waitFor();
  await home();
  await openAlgebra();
  await page.getByLabel('Your answer', { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel('Your answer', { exact: true }).inputValue(),
    'My unfinished answer',
  );
  assert.equal(
    await page.locator('#work').inputValue(),
    'My unfinished reasoning 😃',
  );
  await page.route(
    '**/api/courses/*/answer',
    (route) => route.abort('failed'),
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Check my answer' }).click();
  await page.getByRole('alert').waitFor();
  assert.equal(
    await page.getByLabel('Your answer', { exact: true }).inputValue(),
    'My unfinished answer',
  );
  await page.reload();
  await page
    .getByRole('button', { name: 'General practice', exact: true })
    .click();
  assert.equal(
    await page.getByLabel('Your answer', { exact: true }).inputValue(),
    'My unfinished answer',
  );
  assert.equal(
    await page.locator('#work').inputValue(),
    'My unfinished reasoning 😃',
  );
  assert.match(
    await page.locator('#hint-effect').innerText(),
    /won’t count toward independent mastery/,
  );
  await page.getByRole('button', { name: 'Get a hint', exact: true }).click();
  await page.getByRole('button', { name: 'Hide hint', exact: true }).waitFor();
  assert.match(await page.locator('#hint-effect').innerText(), /Hint used/);
  await page.getByRole('button', { name: 'Hide hint', exact: true }).click();
  console.log('Browser checkpoint: initial');
  await page.getByLabel('Your answer', { exact: true }).fill('x = 7');
  await enterWork('I added 4 and divided by 2.');
  await page.getByRole('button', { name: 'Check my answer' }).click();
  await page
    .getByRole('heading', { name: 'Let’s learn from this one.' })
    .waitFor();
  assert.equal(
    await page.evaluate(
      () =>
        Object.keys(localStorage).filter((k) =>
          k.startsWith('studyloop:draft:v1:'),
        ).length,
    ),
    0,
    'Successfully checked answers clear their drafts',
  );
  assert.match(
    await page.locator('.feedback-essential').innerText(),
    /inverse-operation/,
  );
  assert.match(
    await page.locator('.feedback-next').innerText(),
    /guided correction/,
  );
  assert.equal(
    await page.locator('.feedback-details[open]').count(),
    0,
    'Essential correction should be visible while details remain collapsed',
  );
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route(
    '**/api/courses/*/next',
    async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      data.course.question.prompt =
        'Using the worked example, explain why subtracting the same amount from both sides keeps an equation balanced. For 2x + 4 = 10, subtract 4 from each side. What number remains on the right-hand side? Give the value in your answer, then add your reasoning if it helps explain your approach.';
      data.course.question.context = 'The balance starts at 2x + 4 = 10.';
      data.course.question.teaching.explanation =
        'Keep both sides balanced by applying the same operation. '.repeat(30);
      await route.fulfill({ json: data });
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Continue learning' }).click();
  console.log('Browser checkpoint: repair');
  await page.getByLabel('Your answer', { exact: true }).waitFor();
  assert.equal(
    await page.locator('.sidebar').isVisible(),
    true,
    'Practice keeps workspace navigation',
  );
  assert.equal(
    await page.locator('.lesson-help[open]').count(),
    0,
    'Long teaching content should not push the answer down',
  );
  const topicProgress = page.getByRole('progressbar', {
    name: 'Topics mastered',
  });
  assert.equal(await topicProgress.getAttribute('aria-valuemax'), '3');
  assert.equal(
    await topicProgress.getAttribute('aria-valuenow'),
    '0',
    'Guided practice does not claim mastery',
  );
  assert.equal(await page.locator('.study-progress-track > span').count(), 3);
  assert.equal(
    await page.locator('.study-progress-track > span.current').count(),
    1,
  );
  await page.locator('.study-progress > summary').click();
  assert.match(
    await page
      .locator('.study-progress-topics li[aria-current] small')
      .innerText(),
    /Guided practice.*0\/3/s,
  );
  assert.equal(await page.locator('.study-progress-topics li').count(), 3);
  await page.locator('.study-progress > summary').click();
  await page
    .getByText('The balance starts at 2x + 4 = 10.', { exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByLabel('Your answer', { exact: true })
      .getAttribute('aria-describedby'),
    'question-context practice-prompt',
  );
  await assertStudyContrast();
  const checkBox = await page
    .getByRole('button', { name: 'Check my answer' })
    .boundingBox();
  assert.ok(
    checkBox.y >= 0 && checkBox.y + checkBox.height <= 720,
    'A long guided question and its submit button must fit a laptop viewport',
  );
  assert.ok(
    (await page.locator('.topbar').boundingBox()).y >= 0,
    'Practice keeps the course header visible',
  );
  await page.screenshot({
    path: fileURLToPath(
      new URL(
        '../work/screenshots/studyloop-practice-compact.png',
        import.meta.url,
      ),
    ),
    fullPage: true,
  });
  await page.locator('.lesson-help > summary').first().click();
  await page.getByRole('region', { name: 'Guided teaching' }).waitFor();
  await assertStudyContrast();
  await page.locator('.lesson-help > summary').first().click();
  await page.setViewportSize({ width: 1440, height: 1100 });

  await page.getByLabel('Your answer', { exact: true }).fill('6');
  await enterWork('I divided both sides, then subtracted the constant.');
  // Prove the UI recovers when the server commits but its answer response is lost.
  await page.route(
    '**/api/courses/*/answer',
    async (route) => {
      await route.fetch();
      await route.abort('failed');
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Check my answer' }).click();
  await page.getByRole('heading', { name: 'Correction understood.' }).waitFor();
  await page.getByText('Correction completed', { exact: true }).waitFor();
  assert.match(
    await page.locator('.feedback-next').innerText(),
    /independently/,
  );
  assert.equal(
    await page
      .getByRole('progressbar', { name: 'Topics mastered' })
      .getAttribute('aria-valuenow'),
    '0',
    'Repair milestone does not award mastery',
  );
  await page.screenshot({
    path: fileURLToPath(
      new URL(
        '../../../work/studyloop-milestone-feedback.png',
        import.meta.url,
      ),
    ),
    fullPage: true,
  });

  await page.getByRole('button', { name: 'Continue learning' }).click();
  await page.getByText('New application', { exact: true }).first().waitFor();
  await page.getByLabel('Your answer', { exact: true }).fill('5');
  await enterWork(
    'Subtract the setup fee then divide by the per-member charge.',
  );
  await page.getByRole('button', { name: 'Check my answer' }).click();
  await page.getByRole('heading', { name: 'That’s a step forward.' }).waitFor();
  assert.equal(
    await page
      .locator('.feedback-wrap h2')
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await assertStudyContrast();
  console.log('Browser checkpoint: transfer passed');
  const independentFill = await page
    .locator('.study-progress-track > span.current i')
    .evaluate((el) => parseFloat(el.style.width));
  assert.ok(
    independentFill > 0 && independentFill < 100,
    'An independent correct answer advances the topic segment without claiming mastery',
  );

  await page.getByRole('button', { name: 'Progress' }).click();
  assert.ok(
    (await page
      .getByText(
        'Possible inverse-operation error; confirm with another question.',
        { exact: true },
      )
      .count()) > 0,
  );
  await page.getByRole('button', { name: 'History' }).click();
  assert.equal(await page.locator('.attempt').count(), 3);
  await page
    .getByRole('button', { name: 'Create a course', exact: true })
    .first()
    .click();
  await page.getByLabel('Course name').fill('Biology browser test');
  await page
    .getByRole('button', { name: 'Create course', exact: true })
    .click();
  await page.getByRole('button', { name: 'Open general materials' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'cell-notes.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(
      'Mitosis creates genetically identical daughter cells. Meiosis halves the chromosome number.',
    ),
  });
  await page.getByText('cell-notes.md', { exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Paste text', exact: true }).click();
  await page
    .getByLabel('Notes title', { exact: true })
    .fill('Pasted cell notes');
  await page
    .getByLabel('Paste your notes', { exact: true })
    .fill(
      'The cell cycle includes interphase and mitosis. Mitosis produces two identical daughter cells. '.repeat(
        1000,
      ),
    );
  await page.getByRole('button', { name: 'Save notes', exact: true }).click();
  await page.getByText('Pasted cell notes', { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel('Paste your notes', { exact: true }).inputValue(),
    '',
  );
  await page.getByRole('tab', { name: 'YouTube video', exact: true }).click();
  await page
    .getByLabel('YouTube link', { exact: true })
    .fill('https://youtu.be/aircAruvnKk');
  await page.getByLabel('Video title').fill('Cell video lesson');
  await page
    .getByRole('button', { name: 'Import transcript', exact: true })
    .click();
  await page.getByText('Cell video lesson', { exact: true }).waitFor();
  assert.equal(
    await page
      .getByRole('link', { name: 'Watch video', exact: true })
      .getAttribute('href'),
    'https://www.youtube.com/watch?v=aircAruvnKk',
  );
  await page
    .getByLabel('YouTube link', { exact: true })
    .fill('https://youtu.be/bbbbbbbbbbb');
  await page
    .getByRole('button', { name: 'Import transcript', exact: true })
    .click();
  await page
    .getByRole('alert')
    .getByText(/YouTube could not provide readable captions/)
    .waitFor();
  assert.equal(
    await page.getByLabel('YouTube link', { exact: true }).inputValue(),
    'https://youtu.be/bbbbbbbbbbb',
  );
  await page
    .getByRole('button', { name: 'paste the transcript instead.' })
    .click();
  await page.getByLabel('Paste your notes', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Dismiss error' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    'New material forms should fit mobile',
  );
  await page.getByRole('tab', { name: 'YouTube video', exact: true }).click();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    'YouTube form should fit mobile',
  );
  await page.screenshot({
    path: fileURLToPath(
      new URL(
        '../work/screenshots/studyloop-materials-mobile.png',
        import.meta.url,
      ),
    ),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.screenshot({
    path: fileURLToPath(
      new URL(
        '../work/screenshots/studyloop-materials-desktop.png',
        import.meta.url,
      ),
    ),
    fullPage: true,
  });

  await page
    .getByRole('button', { name: 'Course settings', exact: true })
    .click();
  await page
    .getByLabel('Course name', { exact: true })
    .fill('Renamed browser course');
  await page.getByRole('button', { name: 'Rename course' }).click();
  await page
    .getByRole('heading', { name: 'Renamed browser course', level: 1 })
    .waitFor();
  const exportPath = await page
    .getByRole('link', { name: 'Export record' })
    .getAttribute('href');
  const report = await page.request.get(new URL(exportPath, page.url()).href);
  assert.equal((await report.json()).version, 1);
  await page.getByRole('button', { name: /^Materials/ }).click();
  await page.getByRole('button', { name: 'Remove cell-notes.md' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Remove source', exact: true })
    .click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page
    .getByRole('button', { name: 'Course settings', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Reset practice', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('textbox')
    .fill('Renamed browser course');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Reset practice', exact: true })
    .click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await home();
  await openAlgebra();
  await page.getByRole('heading', { name: 'That’s a step forward.' }).waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'That’s a step forward.' }).waitFor();
  await page.getByRole('button', { name: 'Continue learning' }).click();
  await page.getByLabel('Your answer', { exact: true }).waitFor();
  await page.screenshot({
    path: fileURLToPath(
      new URL('../work/screenshots/studyloop-practice.png', import.meta.url),
    ),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    'Mobile should not overflow',
  );
  assert.equal(
    await page.locator('textarea#answer').count(),
    1,
    'Long answers need a multiline field',
  );
  assert.equal(
    await page.locator('.tutor-details[open]').count(),
    0,
    'Tutor details should not overwhelm the question',
  );
  assert.equal(
    await page
      .getByRole('button', { name: 'Create a course', exact: true })
      .count(),
    0,
    'Practice should focus on learning',
  );
  await enterWork('I cannot decide which operation to use.');
  await page.getByRole('switch', { name: 'Dark mode', exact: true }).click();
  assert.equal(
    await page
      .getByRole('switch', { name: 'Dark mode', exact: true })
      .getAttribute('aria-checked'),
    'true',
  );
  await assertStudyContrast();
  const mobileHelpSizes = await page
    .locator('.sidebar-theme,.hint-button,.dont-know,.answer-actions .primary')
    .evaluateAll((els) =>
      els.map((el) => ({
        w: el.getBoundingClientRect().width,
        h: el.getBoundingClientRect().height,
      })),
    );
  assert.equal(mobileHelpSizes.length, 4);
  assert.ok(mobileHelpSizes.every((x) => x.w >= 44 && x.h >= 44));
  await page.getByRole('switch', { name: 'Dark mode', exact: true }).click();
  await page
    .getByRole('button', { name: 'Skip answer and get help', exact: true })
    .click();
  await page
    .getByRole('heading', { name: 'Let’s learn from this one.' })
    .waitFor();
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await page.locator('.attempt').first().locator('summary').click();
  await page
    .getByText('I cannot decide which operation to use.', { exact: false })
    .waitFor();
  assert.equal(
    await page
      .getByRole('link', { name: 'Export learning record', exact: true })
      .count(),
    0,
  );
  await home();
  await page.getByRole('switch', { name: 'Dark mode', exact: true }).click();
  await openAlgebra();
  await assertStudyContrast();
  const targetSizes = await page
    .locator('.sidebar-theme,.hint-button,.dont-know,.answer-actions .primary')
    .evaluateAll((els) =>
      els.map((el) => ({
        text: el.textContent.trim(),
        w: el.getBoundingClientRect().width,
        h: el.getBoundingClientRect().height,
      })),
    );
  assert.ok(
    targetSizes.every((x) => x.w >= 44 && x.h >= 44),
    JSON.stringify(targetSizes),
  );
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await assertStudyContrast();
  await page.screenshot({
    path: fileURLToPath(
      new URL(
        '../work/screenshots/studyloop-simplified-dark.png',
        import.meta.url,
      ),
    ),
    fullPage: true,
  });
  await page.getByRole('switch', { name: 'Dark mode', exact: true }).click();
  await page
    .getByRole('button', { name: 'Create a course', exact: true })
    .last()
    .click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.screenshot({
    path: fileURLToPath(
      new URL('../work/screenshots/studyloop-mobile.png', import.meta.url),
    ),
    fullPage: true,
  });
  await page.route('**/api/status', (route) =>
    route.fulfill({
      json: {
        mode: 'live',
        model: 'openai/gpt-4.1-nano',
        budget: { limitUsd: 0.5, accountedUsd: 0.0015 },
      },
    }),
  );
  await page.reload();
  await page
    .getByText('App budget: $0.0015 / $0.50', { exact: true })
    .waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    'Live budget meter should fit mobile',
  );
  const restricted = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const restrictedErrors = [];
  restricted.on('pageerror', (error) => restrictedErrors.push(error.message));
  await restricted.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage blocked', 'SecurityError');
      },
    }),
  );
  await restricted.goto(page.url());
  await restricted
    .getByRole('heading', { name: 'Your courses', exact: true })
    .waitFor();
  await restricted
    .getByRole('button', { name: 'Open course: Introductory algebra' })
    .click();
  await restricted
    .getByRole('button', { name: 'General practice', exact: true })
    .click();
  await restricted.locator('.question-card').waitFor();
  assert.deepEqual(
    restrictedErrors,
    [],
    'Restricted browser storage must not crash the study app',
  );
  await restricted.close();
  assert.deepEqual(errors, []);
  console.log(
    'PASS: browser study loop, saved-response recovery, knowledge evidence, history, course creation, upload, switching, mobile layout and dialog.',
  );
} finally {
  releaseMapping?.();
  await browser?.close();
  await new Promise((r) => server.close(r));
  db.close();
}
