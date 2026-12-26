"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { linesDraft } from "./data-lines";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { dropDraft, keepDraft, readDraft } from "@/lib/flow-draft";
import { useEntityStore } from "@/lib/private-query-client";
import {
  answerStep,
  currentStep,
  goBack,
  hasAnswers,
  openStep,
  reviewStep,
  startFlow,
  stepPosition,
  type FlowState,
  type Step,
} from "@/modules/flows/domain/step-flow";

type Draft<V> = FlowState<V> & { requestId: string };

/**
 * Runs a flow of steps on the screen: tells the dialog about the way back and the progress, and
 * keeps what was typed while the tab lives, so closing by accident loses nothing. `requestId` stays
 * with the draft: sent as the id of the item (`create` of `useMutation`) or as the key the route
 * asks for, it keeps a second attempt after a failure from creating the item twice.
 */
export function useStepFlow<V>({
  name,
  steps,
  initial,
  counted = false,
  answered = false,
  footer = false,
}: {
  /** Which draft this is. */
  name: string;
  steps: readonly Step<V>[];
  initial: V;
  /** Shows "3 de 5"; only for flows whose number of steps does not depend on the answers. */
  counted?: boolean;
  /** Every question already has an answer, from a suggestion or a record: starts at the review. */
  answered?: boolean;
  /** The last step ends in a `FormFooter` with the way back in it. */
  footer?: boolean;
}) {
  const store = useEntityStore();
  const dialog = useFormDialog();
  const start = (): Draft<V> => ({
    ...startFlow(steps, initial, answered),
    requestId: crypto.randomUUID(),
  });
  const [draft] = useState(() => readDraft<Draft<V>>(store, name));
  const [state, setState] = useState<Draft<V>>(() => draft ?? start());
  const [resumed, setResumed] = useState(!!draft);
  const [direction, setDirection] = useState(0);
  const finished = useRef(false);
  const forgetLines = () => dropDraft(store, linesDraft(name));
  const update = (next: Draft<V>, way = direction) => {
    setDirection(way);
    setState(next);
    if (finished.current) return;
    if (hasAnswers(next, initial, answered)) keepDraft(store, name, next);
    else dropDraft(store, name);
  };
  const back = (count = 1) => {
    setResumed(false);
    update({ ...state, ...goBack(state, count) }, -1);
  };

  const depth = state.trail.length - 1;
  const { position, total } = stepPosition(steps, state);
  const latestBack = useRef(back);
  useLayoutEffect(() => {
    latestBack.current = back;
  });
  const step = currentStep(state);
  const backInFooter = footer && step === reviewStep;
  const setFlow = dialog?.setFlow;
  useLayoutEffect(() => {
    setFlow?.({
      depth,
      ...(counted && { position, total }),
      backInFooter,
      back: (count) => latestBack.current(count),
    });
  }, [setFlow, depth, counted, position, total, backInFooter]);
  useLayoutEffect(() => () => setFlow?.(null), [setFlow]);

  return {
    step,
    backInFooter,
    values: state.values,
    done: state.done,
    requestId: state.requestId,
    depth,
    /** 1 came forward, -1 came back, 0 just opened. */
    direction,
    /** Opened again with what had been typed before. */
    resumed,
    back,
    answer(patch: Partial<V>, changed = true) {
      setResumed(false);
      update({ ...state, ...answerStep(steps, state, patch, changed) }, 1);
    },
    open(id: string) {
      setResumed(false);
      update({ ...state, ...openStep(state, id) }, 1);
    },
    /** Changes values without leaving the step. */
    change(patch: Partial<V>) {
      update({ ...state, values: { ...state.values, ...patch } });
    },
    restart() {
      forgetLines();
      setResumed(false);
      update(start(), -1);
    },
    /** The item exists: the draft has nothing else to keep. */
    finish() {
      finished.current = true;
      dropDraft(store, name);
      forgetLines();
    },
  };
}
export type StepFlow<V> = ReturnType<typeof useStepFlow<V>>;
