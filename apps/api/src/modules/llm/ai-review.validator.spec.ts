import { AiReviewValidator } from './ai-review.validator';

describe('AiReviewValidator', () => {
  let validator: AiReviewValidator;

  beforeEach(() => {
    validator = new AiReviewValidator();
  });

  it('parses and validates schema-compliant AI review comments', () => {
    const raw = JSON.stringify({
      comments: [
        {
          file: 'src/billing/charge.ts',
          line: 12,
          severity: 'bug',
          comment: 'Missing await on findById call.',
          suggestedFix: 'const customer = await db.customers.findById(id);',
        },
        {
          file: 'src/unrelated/hallucinated.ts',
          line: 5,
          severity: 'style',
          comment: 'Should be filtered out because file is not in PR.',
        },
      ],
    });

    const result = validator.parseAndValidate(raw, new Set(['src/billing/charge.ts']));
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      file: 'src/billing/charge.ts',
      line: 12,
      severity: 'bug',
      comment: 'Missing await on findById call.',
      suggestedFix: 'const customer = await db.customers.findById(id);',
    });
  });

  it('strips markdown code fences even with surrounding explanatory text', () => {
    const raw = [
      'Here is the review:',
      '```json',
      JSON.stringify({
        comments: [
          {
            file: 'src/a.ts',
            line: 4,
            severity: 'performance',
            comment: 'Avoid O(n^2) loop inside handler.',
          },
        ],
      }),
      '```',
      'Let me know if you need more details.',
    ].join('\n');

    const result = validator.parseAndValidate(raw, new Set(['src/a.ts']));
    expect(result).toHaveLength(1);
    expect(result[0].severity).toBe('performance');
  });

  it('throws on invalid JSON', () => {
    expect(() =>
      validator.parseAndValidate('not-json', new Set(['src/a.ts'])),
    ).toThrow('LLM returned invalid JSON');
  });

  it('throws on invalid severity enum', () => {
    const raw = JSON.stringify({
      comments: [
        {
          file: 'src/a.ts',
          line: 3,
          severity: 'critical',
          comment: 'Invalid severity value',
        },
      ],
    });

    expect(() => validator.parseAndValidate(raw, new Set(['src/a.ts']))).toThrow(
      'LLM response failed schema validation',
    );
  });

  it('throws when line number is less than 1 or comment is missing', () => {
    const raw = JSON.stringify({
      comments: [
        {
          file: 'src/a.ts',
          line: 0,
          severity: 'security',
          comment: 'ok',
        },
      ],
    });

    expect(() => validator.parseAndValidate(raw, new Set(['src/a.ts']))).toThrow(
      'LLM response failed schema validation',
    );
  });
});
