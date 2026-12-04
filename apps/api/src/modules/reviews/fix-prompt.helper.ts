export interface FixPromptComment {
  file: string;
  line: number;
  severity: string;
  comment: string;
  editedComment?: string;
  suggestedFix?: string;
}

export function buildGithubReviewBody(params: {
  repoFullName: string;
  prNumber: number;
  prTitle: string;
  headBranch: string;
  baseBranch: string;
  comments: FixPromptComment[];
}): string {
  const { repoFullName, prNumber, prTitle, headBranch, baseBranch, comments } = params;
  const header = `### DiffGuard AI Review (${comments.length} comment${comments.length === 1 ? '' : 's'})`;

  if (comments.length === 0) {
    return header;
  }

  const promptLines = [
    `Fix the following ${comments.length} code review issue(s) found by DiffGuard AI in ${repoFullName} PR #${prNumber} ("${prTitle}", branch \`${headBranch}\` -> \`${baseBranch}\`):`,
    '',
  ];

  comments.forEach((c, idx) => {
    const body = c.editedComment ?? c.comment;
    promptLines.push(`${idx + 1}. [${c.severity.toUpperCase()}] \`${c.file}:${c.line}\``);
    promptLines.push(`   - Issue: ${body}`);
    if (c.suggestedFix) {
      promptLines.push(`   - Suggested fix: \`${c.suggestedFix}\``);
    }
    promptLines.push('');
  });

  promptLines.push(
    'Apply minimal, clean fixes for each item above, preserve existing behavior and formatting, and verify tests/builds pass.',
  );

  return [
    header,
    '',
    '<details>',
    '<summary>Copyable AI Agent Fix Prompt</summary>',
    '',
    '```markdown',
    promptLines.join('\n'),
    '```',
    '',
    '</details>',
  ].join('\n');
}
