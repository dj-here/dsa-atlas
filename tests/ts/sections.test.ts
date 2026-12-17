import { describe, expect, it } from 'vitest';
import { ProblemSectionsSchema, SECTION_TITLES } from '../../src/lib/sections';

describe('13-section outline schema', () => {
  it('defines all 13 canonical study sections', () => {
    expect(SECTION_TITLES).toHaveLength(13);
    expect(SECTION_TITLES.map((s) => s.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
    ]);
  });

  it('validates a complete 13-section payload matching all sub-points', () => {
    const valid = {
      problem_understanding: {
        problem_statement_original:
          'Find two distinct indices in an integer sequence whose values sum to a target value.',
        given_information: 'An integer list nums and an integer target.',
        what_to_find_or_return: 'Return a two-element list containing the valid zero-based indices.',
        expected_output: 'A list [i, j] where i != j and nums[i] + nums[j] == target.',
        input_parameters_summary: 'nums is the input integer list; target is the desired sum.',
        constraints_explained: 'Up to 10^4 elements means O(n log n) or O(n) easily finishes in time.',
        special_conditions: [
          'Cannot reuse the same element index twice',
          'Exactly one valid pair is assumed to exist',
        ],
      },
      input_output: {
        function_signature: 'def two_sum(nums: list[int], target: int) -> list[int]:',
        input_format: 'Python list of integers and a scalar integer target.',
        output_format: 'Two-element list of integer indices.',
        inputs: [
          { name: 'nums', data_type: 'list[int]', description: 'Sequence of integers.' },
          { name: 'target', data_type: 'int', description: 'Desired sum.' },
        ],
        output_kind: 'array (list[int])',
        return_vs_print: 'Returns the index pair list from the function; does not print.',
      },
      examples: {
        worked_examples: [
          {
            title: 'Distinct positive values',
            input_display: 'nums = [4, 9, 1, 7], target = 10',
            output_display: '[1, 2]',
            manual_verification: 'nums[1] + nums[2] = 9 + 1 = 10.',
            special_case_covered: 'Standard unsorted array with answer in middle.',
          },
          {
            title: 'Negative values',
            input_display: 'nums = [-5, 2, 8], target = 3',
            output_display: '[0, 2]',
            manual_verification: '-5 + 8 equals 3 at indices 0 and 2.',
            special_case_covered: 'Negative values combining with positives.',
          },
        ],
        self_check_example_prompt: 'Trace nums = [3, 6, 3], target = 6 on paper.',
        self_check_example_answer: 'Indices [0, 2] since 3 + 3 = 6.',
      },
      edge_cases: {
        empty_input: 'Not valid under problem assumption; guard returns [] safely.',
        single_element: 'Cannot form a pair; returns [].',
        duplicate_elements: 'nums = [5, 5], target = 10 returns [0, 1] without self-pairing.',
        negative_numbers: 'Handled naturally by arithmetic target - val.',
        zero_values: 'nums = [0, 4, 0], target = 0 returns [0, 2].',
        already_sorted_input: 'Still works in O(n) time with hash map.',
        reverse_sorted_input: 'Hash map is order-independent.',
        min_max_constraints: 'Large 32-bit integers fit natively in Python int.',
        no_valid_answer_case: 'Loop finishes and returns [].',
        extra_edge_cases: ['First and last element form the answer pair.'],
      },
      data_structure: {
        required_structures: ['HashMap / HashSet', 'Array'],
        primary: 'Hash Map (dict)',
        auxiliary: ['None'],
        why_required: 'Enables O(1) expected lookup from needed complement back to index.',
        alternative_structures: 'Sorting value-index pairs with two pointers takes O(n log n).',
        advantages: 'Single linear pass without altering array order.',
      },
      approaches: {
        primary_pattern: 'Hash Map Lookup',
        possible_approaches: ['Brute Force', 'Sorting + Two Pointers', 'Hash Map Lookup'],
        brute_force: {
          idea: 'Check every pair (i, j) with nested loops.',
          time_complexity: 'O(n^2)',
          space_complexity: 'O(1)',
          why_less_efficient: 'Repeats linear scans for each element.',
        },
        optimal: {
          algorithm_name: 'Single-Pass Complement Map',
          idea: 'Store each visited number and its index while checking if target - x was seen.',
          why_it_works: 'The second element of any valid pair sees the first already stored.',
          key_insight: 'At index i, the only valid partner is target - nums[i].',
          invariant: 'Dictionary holds all elements strictly before index i.',
          time_complexity: 'O(n)',
          space_complexity: 'O(n)',
        },
      },
      logic_and_pseudocode: {
        smaller_steps: [
          'Create an empty map seen.',
          'Iterate through nums with index i and value x.',
          'Check if target - x is in seen; if yes return indices, else insert seen[x] = i.',
        ],
        conditions_required: ['if (target - x) in seen: return [seen[target - x], i]'],
        loops_required: ['Single loop from index 0 to len(nums) - 1'],
        variable_updates: 'Insert current value into seen only after checking complement.',
        termination_condition: 'Terminates immediately on match or at end of array.',
        pseudocode:
          'seen = {}\nfor i, x in enumerate(nums):\n  if target - x in seen: return [seen[target - x], i]\n  seen[x] = i',
      },
      code_explanation: {
        language: 'python3',
        code: 'class Solution:\n    def twoSum(self, nums: list[int], target: int) -> list[int]:\n        seen = {}\n        for i, val in enumerate(nums):\n            need = target - val\n            if need in seen:\n                return [seen[need], i]\n            seen[val] = i\n        return []',
        parameters_and_return_type: 'Takes nums: list[int], target: int and returns list[int].',
        variables_explained: [
          { name: 'seen', purpose: 'Maps already visited value to its index.' },
          { name: 'need', purpose: 'Target complement required to pair with val.' },
        ],
        conditions_and_loops_explained: [
          'enumerate(nums) yields index and value in order.',
          'Membership test need in seen avoids pairing index i with itself.',
        ],
        builtin_methods_used: [
          { method: 'enumerate()', purpose: 'Provides index-value pairs cleanly.' },
        ],
        line_by_line: [
          { lines: 'Line 3', explanation: 'Initialize empty dictionary.' },
          { lines: 'Lines 5-8', explanation: 'Check complement before recording current value.' },
        ],
      },
      dry_run: {
        example_used: 'nums = [4, 9, 1], target = 10',
        steps: [
          {
            step: 1,
            iteration_or_loop: 'i=0',
            condition_checks: '6 in {} -> False',
            variable_state: 'val=4, need=6',
            container_modifications: 'seen={4:0}',
            action: 'Store index 0',
          },
          {
            step: 2,
            iteration_or_loop: 'i=1',
            condition_checks: '1 in {4:0} -> False',
            variable_state: 'val=9, need=1',
            container_modifications: 'seen={4:0, 9:1}',
            action: 'Store index 1',
          },
          {
            step: 3,
            iteration_or_loop: 'i=2',
            condition_checks: '9 in {4:0,9:1} -> True',
            variable_state: 'val=1, need=9',
            container_modifications: 'unchanged',
            action: 'Return [1, 2]',
          },
        ],
        how_output_is_generated: 'Returns [seen[9], 2] directly upon match.',
        final_result: '[1, 2]',
      },
      complexity: {
        time_complexity_meaning: 'Measures how operations grow relative to array length n.',
        time_complexity: 'O(n)',
        loops_and_recursion_breakdown: 'One single non-nested loop over n items.',
        time_derivation: 'Each element performs O(1) expected dictionary lookup and write.',
        space_complexity: 'O(n)',
        auxiliary_structures_used: 'One hash map storing up to n - 1 entries.',
        space_derivation: 'Linear auxiliary storage in worst case.',
        why_optimized_is_better: 'Avoids quadratic nested pairs check.',
        best_average_worst: 'Best O(1), Average O(n), Worst O(n) time.',
      },
      testing: {
        strategy: 'Validate normal arrays, duplicate numbers, negatives, and minimal length 2.',
        example_tests_summary: ['Standard unsorted input [4, 9, 1, 7]'],
        edge_case_tests_summary: ['Duplicate elements [5, 5]', 'Negative values [-5, 2, 8]'],
        custom_and_constraint_checks: ['Pair at start/end boundaries'],
        expected_vs_actual_verification: 'Assert returned index list matches exact pair.',
        python_test_code:
          'assert Solution().twoSum([4, 9, 1, 7], 10) == [1, 2]\nassert Solution().twoSum([5, 5], 10) == [0, 1]',
      },
      optimization: {
        can_be_optimized_further: 'O(n) time is information-theoretically optimal for unsorted input.',
        reducing_unnecessary_iterations: 'Single pass exits as soon as match is found.',
        avoiding_extra_space: 'If input is sorted and indices are not needed, use O(1) two pointers.',
        brute_vs_optimal_comparison: 'Trades O(n) extra memory for O(n) speedup.',
        time_space_tradeoffs: 'Dictionary uses extra RAM to save quadratic CPU work.',
        reusable_patterns: ['Complement hash lookup for pair/triplet target sums.'],
        follow_up_variants: ['Sorted input Two Sum II with two pointers.'],
      },
      retention: {
        one_liner: 'Trade O(n) hash map space to turn O(n^2) pair search into O(n).',
        solve_without_looking_checklist: [
          'Close code and implement twoSum from scratch in Python.',
          'Explain aloud why lookup happens before insertion.',
        ],
        pattern_identified: 'Hash Map Lookup',
        important_observations: [
          'Checking complement before inserting prevents self-pairing.',
          'Original indices are preserved without sorting.',
        ],
        revisit_guide: 'Re-implement in 3 days and verify duplicate handling.',
        similar_problems: [
          {
            number: 167,
            title: 'Two Sum II - Input Array Is Sorted',
            why_similar: 'Same complement invariant on sorted input with O(1) space.',
          },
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
