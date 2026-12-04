import { randomUUID } from 'node:crypto';
import { markSourcesChanged } from './course-management.js';
import {
  MAX_SOURCE_CHARACTERS,
  MAX_COURSE_CHARACTERS,
  MAX_SOURCES,
} from '../shared/limits.js';
const fail = (message) => Object.assign(new Error(message), { status: 400 });
export function requireSourceRoom(course, count = 1) {
  const remaining = MAX_SOURCES - course.materials.length;
  if (remaining <= 0)
    throw fail(
      `This prototype supports up to ${MAX_SOURCES} sources per ${course.scope ? 'topic' : 'course'}.`,
    );
  if (count > remaining)
    throw fail(
      `Choose at most ${remaining} more ${remaining === 1 ? 'file' : 'files'}.`,
    );
}
export function appendSource(course, source) {
  requireSourceRoom(course);
  const text = source.text.trim();
  if (text.length < 20 || text.includes('\u0000'))
    throw fail(
      'Add at least 20 readable characters. For scanned PDFs, run text recognition first.',
    );
  if (text.length > MAX_SOURCE_CHARACTERS)
    throw fail(
      `A source can contain up to ${MAX_SOURCE_CHARACTERS.toLocaleString('en-US')} characters. This source exceeds the lecture-length storage limit.`,
    );
  if (
    course.materials.reduce((sum, m) => sum + m.text.length, 0) + text.length >
    MAX_COURSE_CHARACTERS
  )
    throw fail(
      `Materials exceed ${MAX_COURSE_CHARACTERS.toLocaleString('en-US')} characters. Add the remaining sources to another ${course.scope ? 'topic' : 'course'}.`,
    );
  const material = {
    ...source,
    text,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  };
  course.materials.push(material);
  markSourcesChanged(course);
  course.logs.push({
    id: randomUUID(),
    stage: 'Source added',
    summary: `Saved ${material.name} (${text.length.toLocaleString()} characters). Available to the retrieval step.`,
    at: new Date().toISOString(),
  });
  return material;
}
