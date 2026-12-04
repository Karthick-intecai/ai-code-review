import { DiffParserService } from './diff-parser.service';

describe('DiffParserService', () => {
  let service: DiffParserService;

  beforeEach(() => {
    service = new DiffParserService();
  });

  it('parses unified diff hunks into DiffView lines and valid right-side line numbers', () => {
    const result = service.parseFile({
      filename: 'src/billing/charge.ts',
      status: 'modified',
      additions: 2,
      deletions: 1,
      patch: [
        '@@ -10,4 +10,5 @@ export async function charge(id: string) {',
        '   const fee = 100;',
        '-  const amount = getAmount(id);',
        '+  const amount = await getAmount(id);',
        '+  if (!amount) throw new Error("Missing amount");',
        '   return amount + fee;',
      ].join('\n'),
    });

    expect(result.filename).toBe('src/billing/charge.ts');
    expect(result.truncated).toBe(false);
    expect(result.lines).toEqual([
      '   const fee = 100;',
      '-  const amount = getAmount(id);',
      '+  const amount = await getAmount(id);',
      '+  if (!amount) throw new Error("Missing amount");',
      '   return amount + fee;',
    ]);
    expect(result.validRightLines).toEqual([10, 11, 12, 13]);
  });

  it('handles missing patch (binary or GitHub-truncated files) gracefully', () => {
    const result = service.parseFile({
      filename: 'assets/logo.png',
      status: 'added',
      additions: 0,
      deletions: 0,
    });

    expect(result.truncated).toBe(true);
    expect(result.lines).toEqual([]);
    expect(result.validRightLines).toEqual([]);
  });

  it('truncates large diffs at maxLinesPerFile', () => {
    const patchLines = ['@@ -1,10 +1,10 @@'];
    for (let i = 1; i <= 10; i += 1) {
      patchLines.push(`+const x${i} = ${i};`);
    }

    const result = service.parseFile(
      {
        filename: 'src/large.ts',
        status: 'added',
        additions: 10,
        deletions: 0,
        patch: patchLines.join('\n'),
      },
      4,
    );

    expect(result.truncated).toBe(true);
    expect(result.lines).toHaveLength(4);
    expect(result.validRightLines).toEqual([1, 2, 3, 4]);
  });
});
