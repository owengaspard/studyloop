/** Remove redundant task labels without shortening or rewriting the actual question. */
export function questionText(prompt) {
  const original = String(prompt || '').trim();
  return (
    original
      .replace(
        /^(?:guided repair|guided correction|worked-example repair|independent diagnostic|independent practice|transfer check|short[- ]answer(?: task)?)\s*(?:\([^\n)]{0,60}\))?\s*:\s*/i,
        '',
      )
      .trim() || original
  );
}
