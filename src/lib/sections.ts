import { z } from 'zod';

export const Section1ProblemUnderstandingSchema = z.object({
  problem_statement_original: z.string().min(20),
  given_information: z.string().min(10),
  what_to_find_or_return: z.string().min(10),
  expected_output: z.string().min(10),
  input_parameters_summary: z.string().min(10),
  constraints_explained: z.string().min(10),
  special_conditions: z.array(z.string().min(3)).min(1),
});

export const Section2InputOutputSchema = z.object({
  function_signature: z.string().min(5),
  input_format: z.string().min(5),
  output_format: z.string().min(5),
  inputs: z
    .array(
      z.object({
        name: z.string().min(1),
        data_type: z.string().min(1),
        description: z.string().min(3),
      })
    )
    .min(1),
  output_kind: z.string().min(2),
  return_vs_print: z.string().min(5),
});

export const Section3ExamplesSchema = z.object({
  worked_examples: z
    .array(
      z.object({
        title: z.string().min(2),
        input_display: z.string().min(1),
        output_display: z.string().min(1),
        manual_verification: z.string().min(10),
        special_case_covered: z.string().min(5),
      })
    )
    .min(2),
  self_check_example_prompt: z.string().min(10),
  self_check_example_answer: z.string().min(5),
});

export const Section4EdgeCasesSchema = z.object({
  empty_input: z.string().min(4),
  single_element: z.string().min(4),
  duplicate_elements: z.string().min(4),
  negative_numbers: z.string().min(4),
  zero_values: z.string().min(4),
  already_sorted_input: z.string().min(4),
  reverse_sorted_input: z.string().min(4),
  min_max_constraints: z.string().min(4),
  no_valid_answer_case: z.string().min(4),
  extra_edge_cases: z.array(z.string().min(4)),
});

export const Section5DataStructureSchema = z.object({
  required_structures: z.array(z.string().min(2)).min(1),
  primary: z.string().min(2),
  auxiliary: z.array(z.string()),
  why_required: z.string().min(10),
  alternative_structures: z.string().min(10),
  advantages: z.string().min(10),
});

export const Section6ApproachesSchema = z.object({
  primary_pattern: z.string().min(2),
  possible_approaches: z.array(z.string().min(3)).min(1),
  brute_force: z.object({
    idea: z.string().min(10),
    time_complexity: z.string().min(2),
    space_complexity: z.string().min(2),
    why_less_efficient: z.string().min(5),
  }),
  optimal: z.object({
    algorithm_name: z.string().min(2),
    idea: z.string().min(10),
    why_it_works: z.string().min(10),
    key_insight: z.string().min(10),
    invariant: z.string().min(5),
    time_complexity: z.string().min(2),
    space_complexity: z.string().min(2),
  }),
});

export const Section7LogicPseudocodeSchema = z.object({
  smaller_steps: z.array(z.string().min(5)).min(2),
  conditions_required: z.array(z.string().min(4)).min(1),
  loops_required: z.array(z.string().min(4)).min(1),
  variable_updates: z.string().min(5),
  termination_condition: z.string().min(5),
  pseudocode: z.string().min(15),
});

export const Section8CodeExplanationSchema = z.object({
  language: z.enum(['python3']),
  code: z.string().min(15),
  parameters_and_return_type: z.string().min(5),
  variables_explained: z
    .array(
      z.object({
        name: z.string().min(1),
        purpose: z.string().min(4),
      })
    )
    .min(1),
  conditions_and_loops_explained: z.array(z.string().min(5)).min(1),
  builtin_methods_used: z.array(
    z.object({
      method: z.string().min(1),
      purpose: z.string().min(4),
    })
  ),
  line_by_line: z
    .array(
      z.object({
        lines: z.string().min(1),
        explanation: z.string().min(5),
      })
    )
    .min(2),
});

export const Section9DryRunSchema = z.object({
  example_used: z.string().min(3),
  steps: z
    .array(
      z.object({
        step: z.number().int().positive(),
        iteration_or_loop: z.string().min(2),
        condition_checks: z.string().min(2),
        variable_state: z.string().min(2),
        container_modifications: z.string().min(2),
        action: z.string().min(3),
      })
    )
    .min(2),
  how_output_is_generated: z.string().min(5),
  final_result: z.string().min(1),
});

export const Section10ComplexitySchema = z.object({
  time_complexity_meaning: z.string().min(5),
  time_complexity: z.string().min(2),
  loops_and_recursion_breakdown: z.string().min(5),
  time_derivation: z.string().min(10),
  space_complexity: z.string().min(2),
  auxiliary_structures_used: z.string().min(4),
  space_derivation: z.string().min(10),
  why_optimized_is_better: z.string().min(5),
  best_average_worst: z.string().min(5),
});

export const Section11TestingSchema = z.object({
  strategy: z.string().min(10),
  example_tests_summary: z.array(z.string().min(3)).min(1),
  edge_case_tests_summary: z.array(z.string().min(3)).min(1),
  custom_and_constraint_checks: z.array(z.string().min(3)).min(1),
  expected_vs_actual_verification: z.string().min(5),
  python_test_code: z.string().min(20),
});

export const Section12OptimizationSchema = z.object({
  can_be_optimized_further: z.string().min(5),
  reducing_unnecessary_iterations: z.string().min(5),
  avoiding_extra_space: z.string().min(5),
  brute_vs_optimal_comparison: z.string().min(5),
  time_space_tradeoffs: z.string().min(5),
  reusable_patterns: z.array(z.string().min(4)).min(1),
  follow_up_variants: z.array(z.string().min(5)).min(1),
});

export const Section13RetentionSchema = z.object({
  one_liner: z.string().min(10),
  solve_without_looking_checklist: z.array(z.string().min(5)).min(2),
  pattern_identified: z.string().min(3),
  important_observations: z.array(z.string().min(5)).min(2),
  revisit_guide: z.string().min(10),
  similar_problems: z.array(
    z.object({
      number: z.number().int().positive().nullable(),
      title: z.string().min(2),
      why_similar: z.string().min(5),
    })
  ),
  flashcard_qa: z
    .array(
      z.object({
        question: z.string().min(5),
        answer: z.string().min(5),
      })
    )
    .min(2),
});

export const ProblemSectionsSchema = z.object({
  problem_understanding: Section1ProblemUnderstandingSchema,
  input_output: Section2InputOutputSchema,
  examples: Section3ExamplesSchema,
  edge_cases: Section4EdgeCasesSchema,
  data_structure: Section5DataStructureSchema,
  approaches: Section6ApproachesSchema,
  logic_and_pseudocode: Section7LogicPseudocodeSchema,
  code_explanation: Section8CodeExplanationSchema,
  dry_run: Section9DryRunSchema,
  complexity: Section10ComplexitySchema,
  testing: Section11TestingSchema,
  optimization: Section12OptimizationSchema,
  retention: Section13RetentionSchema,
});

export type ProblemSections = z.infer<typeof ProblemSectionsSchema>;

export interface TestSummary {
  passed: boolean;
  passed_count: number;
  failed_count: number;
  duration_ms: number;
  stdout: string;
  stderr: string;
  error_type?: string | null;
}

export const SECTION_TITLES: ReadonlyArray<{
  key: keyof ProblemSections;
  number: number;
  title: string;
  spoiler?: boolean;
}> = [
  { key: 'problem_understanding', number: 1, title: 'Understanding the Problem Statement' },
  { key: 'input_output', number: 2, title: 'Understanding Input and Output' },
  { key: 'examples', number: 3, title: 'Understanding Examples' },
  { key: 'edge_cases', number: 4, title: 'Identifying Edge Cases' },
  { key: 'data_structure', number: 5, title: 'Identifying the Data Structure' },
  { key: 'approaches', number: 6, title: 'Identifying the Algorithm / Approach' },
  { key: 'logic_and_pseudocode', number: 7, title: 'Developing the Logic', spoiler: true },
  { key: 'code_explanation', number: 8, title: 'Understanding the Code', spoiler: true },
  { key: 'dry_run', number: 9, title: 'Dry Run / Trace the Code', spoiler: true },
  { key: 'complexity', number: 10, title: 'Time and Space Complexity', spoiler: true },
  { key: 'testing', number: 11, title: 'Testing the Solution', spoiler: true },
  {
    key: 'optimization',
    number: 12,
    title: 'Optimization and Problem-Solving Skills',
    spoiler: true,
  },
  { key: 'retention', number: 13, title: 'Learning and Retention' },
];
