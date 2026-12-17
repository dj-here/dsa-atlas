import { describe, expect, it } from 'vitest';
import {
  addDaysToIsoDate,
  computeProgressSummary,
  isRevisionDue,
  parseImportedProgressJson,
  type ProgressStore,
} from '../../src/lib/local-progress';

describe('browser local progress and revision reminders', () => {
  it('adds days accurately across month boundaries', () => {
    expect(addDaysToIsoDate('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('detects due and overdue revisions accurately', () => {
    const store: ProgressStore = {
      version: 1,
      entries: {
        'two-sum': {
          number: 1,
          slug: 'two-sum',
          title: 'Two Sum',
          studyStatus: 'solved',
          confidence: 3,
          lastPracticedAt: '2026-12-10T10:00:00Z',
          nextRevisionAt: '2026-12-15',
          revisionIntervalDays: 3,
          notes: 'Hash map',
        },
        '3sum': {
          number: 15,
          slug: '3sum',
          title: '3Sum',
          studyStatus: 'revisit',
          confidence: 1,
          lastPracticedAt: '2026-12-16T10:00:00Z',
          nextRevisionAt: '2026-12-20',
          revisionIntervalDays: 7,
          notes: '',
        },
      },
    };

    expect(isRevisionDue(store.entries['two-sum'], '2026-12-17')).toBe(true);
    expect(isRevisionDue(store.entries['3sum'], '2026-12-17')).toBe(false);

    const summary = computeProgressSummary(store, '2026-12-17');
    expect(summary.solvedCount).toBe(1);
    expect(summary.revisitCount).toBe(1);
    expect(summary.dueCount).toBe(1);
    expect(summary.dueItems[0]?.slug).toBe('two-sum');
  });

  it('rejects malformed imported backup JSON', () => {
    expect(parseImportedProgressJson('{"bad": true}')).toBeNull();
    expect(parseImportedProgressJson('not json')).toBeNull();
  });
});
