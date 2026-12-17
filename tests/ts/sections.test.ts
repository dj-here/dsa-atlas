import { describe, expect, it } from 'vitest';
import { ProblemSectionsSchema, SECTION_TITLES } from '../../src/lib/sections';

describe('13-section outline schema', () => {
  it('defines all 13 canonical study sections', () => {
    expect(SECTION_TITLES).toHaveLength(13);
    expect(SECTION_TITLES.map((s) => s.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
    ]);
  });

  it('validates a complete 13-section payload', () => {
    const valid = {
      problem_understanding: {
        summary: 'Find two distinct positions in an integer list whose values add to a target sum.',
        core_objective: 'Return the zero-based pair of indices summing to target.',
        key_assumptions: ['Exactly one valid pair exists', 'Same element cannot be reused twice'],
        mental_model: 'As you scan left to right, check if your required complement already appeared.',
      },
      input_output: {
        function_signature: 'def two_sum(nums: list[int], target: int) -> list[int]:',
        inputs: [
          { name: 'nums', type: 'list[int]', description: 'Sequence of integers.' },
          { name: 'target', type: 'int', description: 'Desired sum.' },
        ],
        output: { type: 'list[int]', description: 'Pair of distinct valid indices.' },
        constraints_summary: ['2 <= len(nums) <= 10^4', 'Integers may be negative or zero'],
      },
      examples: [
        {
          title: 'Distinct positive values',
          input_display: 'nums = [4, 9, 1, 7], target = 10',
          output_display: '[1, 2]',
          walkthrough: '9 + 1 equals 10 at indices 1 and 2.',
        },
        {
          title: 'Negative values',
          input_display: 'nums = [-5, 2, 8], target = 3',
          output_display: '[0, 2]',
          walkthrough: '-5 + 8 equals 3 at indices 0 and 2.',
        },
      ],
      edge_cases: [
        {
          case_name: 'Duplicate values',
          scenario: 'nums = [5, 5], target = 10',
          expected_behavior: 'Returns [0, 1] because checking map before inserting avoids self-pairing.',
        },
        {
          case_name: 'Zero values',
          scenario: 'nums = [0, 4, 0], target = 0',
          expected_behavior: 'Returns [0, 2] accurately.',
        },
      ],
      data_structure: {
        primary: 'Hash Map (dict)',
        auxiliary: ['None'],
        rationale: 'Provides O(1) average-time complement lookup while preserving element index.',
        alternatives_considered: 'Sorting + two pointers takes O(n log n) and loses original indices.',
      },
      approaches: {
        primary_pattern: 'Hash Map Lookup',
        brute_force: {
          idea: 'Check every pair (i, j) with nested loops.',
          time_complexity: 'O(n^2)',
          space_complexity: 'O(1)',
          limitation: 'Quadratic scan times out on large arrays.',
        },
        optimal: {
          idea: 'Single pass recording value -> index in a dictionary.',
          key_insight: 'At index i, the only partner needed is target - nums[i].',
          invariant: 'Dictionary contains all elements strictly before index i.',
          time_complexity: 'O(n)',
          space_complexity: 'O(n)',
        },
      },
      logic_and_pseudocode: {
        step_by_step: [
          'Initialize empty hash map seen.',
          'For each index i and value x in nums, compute complement = target - x.',
          'If complement in seen, return [seen[complement], i]; otherwise store seen[x] = i.',
        ],
        pseudocode: 'seen = {}\nfor i, x in enumerate(nums):\n  if target - x in seen: return [seen[target - x], i]\n  seen[x] = i',
      },
      code_explanation: {
        language: 'python3',
        code: 'class Solution:\n    def twoSum(self, nums: list[int], target: int) -> list[int]:\n        seen = {}\n        for i, val in enumerate(nums):\n            need = target - val\n            if need in seen:\n                return [seen[need], i]\n            seen[val] = i\n        return []',
        line_by_line: [
          { lines: 'Line 3', explanation: 'Initialize dictionary mapping seen numbers to indices.' },
          { lines: 'Lines 5-7', explanation: 'Lookup complement before storing current element.' },
        ],
      },
      dry_run: {
        example_used: 'nums = [4, 9, 1], target = 10',
        steps: [
          { step: 1, state: 'i=0, val=4, seen={}', action: 'need=6 missing; store seen[4]=0' },
          { step: 2, state: 'i=1, val=9, seen={4:0}', action: 'need=1 missing; store seen[9]=1' },
          { step: 3, state: 'i=2, val=1, seen={4:0,9:1}', action: 'need=9 found -> return [1, 2]' },
        ],
        final_result: '[1, 2]',
      },
      complexity: {
        time_complexity: 'O(n)',
        time_derivation: 'Each of the n array elements triggers O(1) expected hash lookup and insertion.',
        space_complexity: 'O(n)',
        space_derivation: 'Hash map stores at most n - 1 entries before finding the match.',
        best_average_worst: 'Best O(1), Average O(n), Worst O(n) space/time.',
      },
      testing: {
        strategy: 'Validate normal arrays, duplicate numbers, negatives, and minimal length 2.',
        test_cases_summary: ['Standard unsorted input', 'Duplicate values forming target'],
        python_test_code:
          'assert Solution().twoSum([4, 9, 1, 7], 10) == [1, 2]\nassert Solution().twoSum([5, 5], 10) == [0, 1]',
      },
      optimization: {
        bottlenecks_addressed: 'Eliminated nested inner scan via single-pass hash lookup.',
        space_or_constant_optimizations: ['Check membership before insertion to avoid extra pass.'],
        follow_up_variants: ['Sorted input allows O(1) space using two pointers.'],
      },
      retention: {
        one_liner: 'Trade O(n) hash map space to turn O(n^2) pair search into O(n).',
        recognition_triggers: ['Need two items summing to a target', 'Index lookup matters'],
        common_mistakes: [
          'Pre-populating map causing element to match itself',
          'Returning values instead of indices',
        ],
        flashcard_qa: [
          {
            question: 'Why check complement before inserting current element?',
            answer: 'Prevents using the same index twice when target == 2 * nums[i].',
          },
          {
            question: 'What if the array is already sorted and only values matter?',
            answer: 'Two pointers achieve O(1) auxiliary space.',
          },
        ],
      },
    };

    const parsed = ProblemSectionsSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
  });
});
