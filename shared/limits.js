// Storage limits are independent from the much smaller per-request AI context.
export const MAX_SOURCE_CHARACTERS = 1_000_000;
export const MAX_COURSE_CHARACTERS = 5_000_000;
export const MAX_SOURCES = 10;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
