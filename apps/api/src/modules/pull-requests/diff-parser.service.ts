import { Injectable } from '@nestjs/common';
import { GithubPrFileResponse } from '../../common/github/github-api.service';

export interface ParsedDiffLine {
  type: 'add' | 'del' | 'context';
  content: string;
  oldLine?: number;
  newLine?: number;
}

export interface ParsedDiffFile {
  filename: string;
  status: GithubPrFileResponse['status'];
  additions: number;
  deletions: number;
  lines: string[];
  structuredLines: ParsedDiffLine[];
  validRightLines: number[];
  truncated: boolean;
}

const HUNK_HEADER_REGEX = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
const DEFAULT_MAX_LINES_PER_FILE = 400;

@Injectable()
export class DiffParserService {
  parseFiles(
    files: GithubPrFileResponse[],
    maxLinesPerFile = DEFAULT_MAX_LINES_PER_FILE,
  ): ParsedDiffFile[] {
    return files.map((file) => this.parseFile(file, maxLinesPerFile));
  }

  parseFile(
    file: GithubPrFileResponse,
    maxLinesPerFile = DEFAULT_MAX_LINES_PER_FILE,
  ): ParsedDiffFile {
    if (!file.patch) {
      return {
        filename: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        lines: [],
        structuredLines: [],
        validRightLines: [],
        truncated: true,
      };
    }

    const rawLines = file.patch.split('\n');
    const lines: string[] = [];
    const structuredLines: ParsedDiffLine[] = [];
    const validRightLines: number[] = [];

    let oldLine = 0;
    let newLine = 0;
    let truncated = false;

    for (const raw of rawLines) {
      if (raw.startsWith('@@')) {
        const match = HUNK_HEADER_REGEX.exec(raw);
        if (match) {
          oldLine = Number(match[1]);
          newLine = Number(match[2]);
        }
        continue;
      }

      if (raw.startsWith('\\ No newline at end of file')) {
        continue;
      }

      if (lines.length >= maxLinesPerFile) {
        truncated = true;
        break;
      }

      if (raw.startsWith('+')) {
        lines.push(raw);
        structuredLines.push({
          type: 'add',
          content: raw.slice(1),
          newLine,
        });
        validRightLines.push(newLine);
        newLine += 1;
      } else if (raw.startsWith('-')) {
        lines.push(raw);
        structuredLines.push({
          type: 'del',
          content: raw.slice(1),
          oldLine,
        });
        oldLine += 1;
      } else {
        const normalized = raw.startsWith(' ') ? raw : ` ${raw}`;
        lines.push(normalized);
        structuredLines.push({
          type: 'context',
          content: normalized.slice(1),
          oldLine,
          newLine,
        });
        validRightLines.push(newLine);
        oldLine += 1;
        newLine += 1;
      }
    }

    return {
      filename: file.filename,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
      lines,
      structuredLines,
      validRightLines,
      truncated,
    };
  }
}
