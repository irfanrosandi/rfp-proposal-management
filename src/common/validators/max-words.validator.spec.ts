import { MaxWordsConstraint } from './max-words.validator';

describe('MaxWordsConstraint', () => {
  let validator: MaxWordsConstraint;

  beforeEach(() => {
    validator = new MaxWordsConstraint();
  });

  it('should pass for text with fewer than 1000 words', () => {
    const text = Array(500).fill('word').join(' ');
    expect(validator.validate(text)).toBe(true);
  });

  it('should pass for text with exactly 1000 words', () => {
    const text = Array(1000).fill('word').join(' ');
    expect(validator.validate(text)).toBe(true);
  });

  it('should fail for text with more than 1000 words', () => {
    const text = Array(1001).fill('word').join(' ');
    expect(validator.validate(text)).toBe(false);
  });

  it('should handle multiple consecutive spaces', () => {
    const text = 'one   two   three';
    expect(validator.validate(text)).toBe(true);
  });

  it('should handle text with tabs and newlines', () => {
    const text = 'one\ttwo\nthree\r\nfour';
    expect(validator.validate(text)).toBe(true);
  });

  it('should pass for empty string (deferred to @IsNotEmpty)', () => {
    expect(validator.validate('')).toBe(true);
  });

  it('should pass for null/undefined (deferred to @IsNotEmpty)', () => {
    expect(validator.validate(null as unknown as string)).toBe(true);
    expect(validator.validate(undefined as unknown as string)).toBe(true);
  });

  it('should return correct default message', () => {
    expect(validator.defaultMessage()).toBe(
      'Summary must not exceed 1000 words',
    );
  });
});
