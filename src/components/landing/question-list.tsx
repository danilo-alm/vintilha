"use client";
import { useId, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./landing.module.css";

export interface Question {
  key: string;
  question: string;
  /** The answer in the desktop's layout, beside the list. */
  wide: ReactNode;
  /** The answer in the phone's layout, below its question. */
  phone: ReactNode;
}

/**
 * Questions answered by the product's own screens, one at a time: beside the list where there is
 * room, and below the question otherwise. Without JavaScript every answer follows its question.
 */
export function QuestionList({ questions }: { questions: Question[] }) {
  const [shown, setShown] = useState(questions[0]?.key);
  const id = useId();
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-10">
      <ul className="flex flex-col gap-1.5">
        {questions.map(({ key, question, phone }) => {
          const active = key === shown;
          return (
            <li key={key}>
              <h3>
                <button
                  type="button"
                  aria-expanded={active}
                  aria-controls={`${id}${key}-phone ${id}${key}-wide`}
                  onClick={() => setShown(key)}
                  className={cn(
                    "flex min-h-16 w-full items-center justify-between gap-3 rounded-xl px-[18px] py-3.5 text-left text-lg leading-[1.35] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    active
                      ? "bg-data-soft text-foreground"
                      : "text-muted-foreground hover:bg-subtle/60",
                  )}
                >
                  {question}
                  <ChevronRight
                    aria-hidden="true"
                    className="size-5 shrink-0"
                  />
                </button>
              </h3>
              <div
                id={`${id}${key}-phone`}
                className={cn(
                  "mt-2 mb-4 rounded-2xl bg-data-soft p-3 lg:hidden noscript:block",
                  active ? styles.switch : "hidden",
                )}
              >
                <div className="mx-auto max-w-[26.25rem] rounded-xl bg-background p-2.5">
                  {phone}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="hidden min-h-[32.5rem] items-center justify-center rounded-2xl bg-data-soft p-8 lg:flex noscript:hidden">
        {questions.map(({ key, wide }) => (
          <div
            key={key}
            id={`${id}${key}-wide`}
            className={cn(
              "w-full max-w-[48.25rem] rounded-xl bg-background p-4",
              key === shown ? styles.switch : "hidden",
            )}
          >
            {wide}
          </div>
        ))}
      </div>
    </div>
  );
}
