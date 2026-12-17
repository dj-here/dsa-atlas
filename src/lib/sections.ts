import { z } from 'zod';

export const Section1ProblemUnderstandingSchema = z.object({
  summary: z.string().min(20),
  core_objective: z.string().min(10),
  key_assumptions: z.array(z.string().min(3)).min(1),
  mental_model: z.string().min(10),
});

export const Section2InputOutputSchema = z.object({
  function_signature: z.string().min(5),
  inputs: z
    .array(
      z.object({
        name: z.string().min(1),
        type: z.string().min(1),
        description: z.string().min(3),
      })
    )
    .min(1),
  output: z.object({
    type: z.string().min(1),
    description: z.string().min(3),
  }),
  constraints_summary: z.array(z.string().min(3)).min(1),
});

export const Section3ExampleSchema = z.object({
  title: z.string().min(2),
  input_display: z.string().min(1),
  output_display: z.string().min(1),
  walkthrough: z.string().min(10),
});

export const Section4EdgeCaseSchema = z.object({
  case_name: z.string().min(2),
  scenario: z.string().min(5),
  expected_behavior: z.string().min(5),
});

export const Section5DataStructureSchema = z.object({
  primary: z.string().min(2),
  auxiliary: z.array(z.string()),
  rationale: z.string().min(10),
  alternatives_considered: z.string().min(5),
});

export const Section6ApproachesSchema = z.object({
  primary_pattern: z.string().min(2),
  brute_force: z.object({
    idea: z.string().min(10),
    time_complexity: z.string().min(2),
    space_complexity: z.string().min(2),
    limitation: z.string().min(5),
  }),
  optimal: z.object({
    idea: z.string().min(10),
    key_insight: z.string().min(10),
    invariant: z.string().min(5),
    time_complexity: z.string().min(2),
    space_complexity: z.string().min(2),
  }),
});

export const Section7LogicPseudocodeSchema = z.object({
  step_by_step: z.array(z.string().min(5)).min(2),
  pseudocode: z.string().min(15),
});

export const Section8CodeExplanationSchema = z.object({
  language: z.literal('python3'),
  code: z.string().min(15),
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
        state: z.string().min(2),
        action: z.string().min(3),
      })
    )
    .min(2),
  final_result: z.string().min(1),
});

export const Section10ComplexitySchema = z.object({
  time_complexity: z.string().min(2),
  time_derivation: z.string().min(10),
  space_complexity: z.string().min(2),
  space_derivation: z.string().min(10),
  best_average_worst: z.string().min(5),
});

export const Section11TestingSchema = z.object({
  strategy: z.string().min(10),
  test_cases_summary: z.array(z.string().min(3)).min(2),
  python_test_code: z.string().min(20),
});

export const Section12OptimizationSchema = z.object({
  bottlenecks_addressed: z.string().min(5),
  space_or_constant_optimizations: z.array(z.string().min(5)).min(1),
  follow_up_variants: z.array(z.string().min(5)).min(1),
});

export const Section13RetentionSchema = z.object({
  one_liner: z.string().min(10),
  recognition_triggers: z.array(z.string().min(5)).min(2),
  common_mistakes: z.array(z.string().min(5)).min(2),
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
  examples: z.array(Section3ExampleSchema).min(2),
  edge_cases: z.array(Section4EdgeCaseSchema).min(2),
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
  { key: 'problem_understanding', number: 1, title: 'Problem Understanding' },
  { key: 'input_output', number: 2, title: 'Input & Output Contract' },
  { key: 'examples', number: 3, title: 'Original Examples' },
  { key: 'edge_cases', number: 4, title: 'Edge Cases' },
  { key: 'data_structure', number: 5, title: 'Data Structure Selection' },
  { key: 'approaches', number: 6, title: 'Approaches & Pattern' },
  { key: 'logic_and_pseudocode', number: 7, title: 'Logic & Pseudocode', spoiler: true },
  { key: 'code_explanation', number: 8, title: 'Python Code & Explanation', spoiler: true },
  { key: 'dry_run', number: 9, title: 'Step-by-Step Dry Run', spoiler: true },
  { key: 'complexity', number: 10, title: 'Complexity Analysis', spoiler: true },
  { key: 'testing', number: 11, title: 'Automated Testing', spoiler: true },
  { key: 'optimization', number: 12, title: 'Optimization & Follow-ups', spoiler: true },
  { key: 'retention', number: 13, title: 'Retention & Active Recall' },
];
