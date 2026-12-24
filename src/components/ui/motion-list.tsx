"use client";

import { Component, createRef, type ReactNode } from "react";
import { ghostOf, play } from "@/lib/motion";

type Places = Map<Element, DOMRect>;

/** Above this the change is another list, not items of the same one coming or going. */
const few = 3;
const many = 60;

/**
 * A list whose items may come and go while it is on the page: the one that leaves fades where it
 * was, the others close the space, and the one that arrives (or comes back with "Undo") appears in
 * its place. One thing at a time, or a line would cross another. When `of` changes it is another
 * list (a filter, a search) and nothing here moves: that is for `SwitchMotion`.
 *
 * A class because the places have to be read right before React changes the page.
 */
export class MotionList extends Component<{
  as?: "ul" | "ol";
  /** Which list this is. */
  of?: string;
  className?: string;
  children: ReactNode;
}> {
  list = createRef<HTMLUListElement & HTMLOListElement>();

  items() {
    return Array.from(this.list.current?.children ?? []).filter(
      (item): item is HTMLElement =>
        item instanceof HTMLElement && !item.hasAttribute("data-ghost"),
    );
  }

  getSnapshotBeforeUpdate(): Places | null {
    const items = this.items();
    return items.length > 0 && items.length <= many
      ? new Map(items.map((item) => [item, item.getBoundingClientRect()]))
      : null;
  }

  componentDidUpdate(
    { of }: Readonly<{ of?: string }>,
    _: unknown,
    before: Places | null,
  ) {
    const list = this.list.current;
    if (!before || !list || of !== this.props.of) return;
    const items = this.items();
    const present = new Set<Element>(items);
    const arrived = items.filter((item) => !before.has(item));
    const left = [...before].filter(([item]) => !present.has(item));
    if (
      arrived.length + left.length === 0 ||
      arrived.length > few ||
      left.length > few
    )
      return;
    for (const item of items) {
      const from = before.get(item);
      if (!from) continue;
      const to = item.getBoundingClientRect();
      const x = from.left - to.left;
      const y = from.top - to.top;
      if (x || y)
        play(
          item,
          [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }],
          "move",
          "move",
          left.length > 0 ? "press" : undefined,
        );
    }
    for (const item of arrived)
      play(
        item,
        [
          { opacity: 0, transform: "scale(0.96)" },
          { opacity: 1, transform: "none" },
        ],
        "enter",
        "enter",
        "press",
      );
    const frame = list.getBoundingClientRect();
    for (const [item, from] of left) {
      const ghost = ghostOf(item as HTMLElement);
      Object.assign(ghost.style, {
        position: "absolute",
        margin: "0",
        left: `${from.left - frame.left - list.clientLeft}px`,
        top: `${from.top - frame.top - list.clientTop}px`,
        width: `${from.width}px`,
        height: `${from.height}px`,
      });
      list.append(ghost);
      const leaving = play(
        ghost,
        [
          { opacity: 1, transform: "none" },
          { opacity: 0, transform: "scale(0.96)" },
        ],
        "exit",
        "exit",
      );
      if (!leaving) {
        ghost.remove();
        continue;
      }
      leaving.onfinish = leaving.oncancel = () => ghost.remove();
    }
  }

  render() {
    const { as: List = "ul", className, children } = this.props;
    return (
      <List ref={this.list} className={`relative ${className ?? ""}`}>
        {children}
      </List>
    );
  }
}
