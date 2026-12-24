/**
 * The back gesture of the device inside a flow of steps. Each step has an entry of the browser's
 * history at the same address, so going back leaves the step and not the page. Next copies its own
 * state into these entries (`window.history.pushState` is integrated with its router). Whoever
 * closes the flow takes its entries away; one that was left behind is skipped.
 */
type Mark = { session: string; owner: number; step: number };
type Traveller = { owner: number; arrive: (step: number) => void };

// Entries of before a reload carry another session: no flow answers for them.
const session = `${Date.now()}-${Math.random()}`;
/** How long the browser may take to travel before the flow stops waiting for it. */
const patience = 500;
let owners = 0;
const flows = new Set<Traveller>();
let listening = false;

const markOf = (): Mark | undefined =>
  (window.history.state as { flowStep?: Mark } | null)?.flowStep;

function onPopState() {
  const mark = markOf();
  const owner =
    mark?.session === session
      ? [...flows].find((flow) => flow.owner === mark.owner)
      : undefined;
  if (mark && !owner) return window.history.go(-mark.step);
  for (const flow of flows)
    flow.arrive(flow.owner === mark?.owner ? mark.step : 0);
}

export interface BackSteps {
  /** How many steps going back must undo; 0 leaves no entry behind. */
  set: (depth: number) => void;
  /**
   * Takes every entry away and resolves once the browser is back where the flow was opened. Always
   * resolves: a browser that does not answer in time leaves entries behind, and they are skipped.
   */
  release: () => Promise<void>;
  /** The flow is over: takes its entries away and stops listening. */
  stop: () => void;
}

/** `onBack` gets how many steps were undone; answering `false` refuses, and the entries return. */
export function trackBackSteps(
  onBack: (steps: number) => boolean | void,
): BackSteps {
  const owner = ++owners;
  let current = 0;
  let wanted = 0;
  let travelling = false;
  let stopped = false;
  let released: (() => void)[] = [];
  let waiting: ReturnType<typeof setTimeout> | undefined;

  const giveUp = () => {
    travelling = false;
    // Whoever is leaving goes on; a flow still open tries again at its next step.
    if (!stopped && !released.length) return;
    current = wanted = 0;
    settle();
  };
  const settle = () => {
    if (travelling) return;
    if (wanted < current) {
      // A link already took the person elsewhere: the entries are behind, and going back skips them.
      if (markOf()?.owner === owner) {
        travelling = true;
        waiting = setTimeout(giveUp, patience);
        window.history.go(wanted - current);
        return;
      }
      current = wanted = 0;
    }
    while (current < wanted)
      window.history.pushState(
        { flowStep: { session, owner, step: ++current } satisfies Mark },
        "",
      );
    if (current === 0) {
      for (const done of released) done();
      released = [];
      if (stopped) flows.delete(flow);
    }
  };
  const flow: Traveller = {
    owner,
    arrive(step) {
      if (travelling) {
        clearTimeout(waiting);
        travelling = false;
        current = step;
        return settle();
      }
      const undone = current - step;
      current = step;
      if (undone > 0 && onBack(undone) !== false) wanted = step;
      settle();
    },
  };
  flows.add(flow);
  if (!listening) {
    listening = true;
    window.addEventListener("popstate", onPopState);
    const left = markOf();
    if (left && left.session !== session) window.history.go(-left.step);
  }
  return {
    set(depth) {
      wanted = depth;
      settle();
    },
    release: () =>
      new Promise((resolve) => {
        released.push(resolve);
        wanted = 0;
        settle();
      }),
    stop() {
      stopped = true;
      wanted = 0;
      settle();
    },
  };
}
