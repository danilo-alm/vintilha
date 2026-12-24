/**
 * One question at a time, as data. Which question comes next, what an answer undoes and where the
 * way back leads are decided here, without React, so the web and an app ask in the same order.
 */
export interface Step<V> {
  id: string;
  /** The question exists only while this holds. */
  when?: (values: V) => boolean;
  /** Answers that stop making sense when this one changes. */
  clears?: readonly string[];
}

export interface FlowState<V> {
  values: V;
  /** Steps already answered, also the ones left out on purpose. */
  done: readonly string[];
  /** The steps the person went through; the last one is on the screen. */
  trail: readonly string[];
}

/** What comes after the last question: the review. */
export const reviewStep = "review";

export const visibleSteps = <V>(steps: readonly Step<V>[], values: V) =>
  steps.filter((step) => !step.when || step.when(values));

/** The first question still without an answer, or the review. */
export const nextStep = <V>(
  steps: readonly Step<V>[],
  { values, done }: Pick<FlowState<V>, "values" | "done">,
) =>
  visibleSteps(steps, values).find(({ id }) => !done.includes(id))?.id ??
  reviewStep;

export function startFlow<V>(
  steps: readonly Step<V>[],
  values: V,
  /** Every question already has an answer, so it starts at the review. */
  answered = false,
): FlowState<V> {
  const done = answered ? steps.map(({ id }) => id) : [];
  return { values, done, trail: [nextStep(steps, { values, done })] };
}

export const currentStep = <V>({ trail }: FlowState<V>) => trail.at(-1)!;

/** Records the answer of the step on the screen and goes to the next open question. */
export function answerStep<V>(
  steps: readonly Step<V>[],
  state: FlowState<V>,
  patch: Partial<V>,
  /** The answer is another one than before; only then does it undo what depended on it. */
  changed = true,
): FlowState<V> {
  const id = currentStep(state);
  const cleared = changed
    ? (steps.find((step) => step.id === id)?.clears ?? [])
    : [];
  const values = { ...state.values, ...patch };
  const done = [
    ...state.done.filter((item) => item !== id && !cleared.includes(item)),
    id,
  ];
  return {
    values,
    done,
    trail: [...state.trail, nextStep(steps, { values, done })],
  };
}

/** Opens an answered question again, from the review or from the list of answers. */
export const openStep = <V>(state: FlowState<V>, id: string): FlowState<V> => ({
  ...state,
  trail: [...state.trail, id],
});

export const goBack = <V>(state: FlowState<V>, steps = 1): FlowState<V> => ({
  ...state,
  trail: state.trail.slice(0, Math.max(1, state.trail.length - steps)),
});

/** "3 de 5", counting the review as the last one. */
export function stepPosition<V>(
  steps: readonly Step<V>[],
  state: FlowState<V>,
) {
  const visible = visibleSteps(steps, state.values);
  const index = visible.findIndex(({ id }) => id === currentStep(state));
  return {
    position: (index < 0 ? visible.length : index) + 1,
    total: visible.length + 1,
  };
}

/** Something was typed or chosen, so closing would lose it. */
export const hasAnswers = <V>(
  state: FlowState<V>,
  initial: V,
  answered = false,
) =>
  (!answered && state.done.length > 0) ||
  JSON.stringify(state.values) !== JSON.stringify(initial);
