/** Class for a prompt or answer: short text is shown big, long text at a size made for reading. */
export function textSize(text: string): '' | 'is-medium' | 'is-long' {
  if (text.length > 90) return 'is-long';
  return text.length > 32 ? 'is-medium' : '';
}
