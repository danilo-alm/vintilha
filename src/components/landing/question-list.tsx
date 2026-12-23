"use client";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface Question {
  key: string;
  question: string;
  figure: ReactNode;
}

/**
 * Questions answered by the product's own screens. Every screen is always on the page; where there is
 * room beside the list one shows at a time, and below that each follows its question.
 */
export function QuestionList({ questions }: { questions: Question[] }) {
  const [shown, setShown] = useState(questions[0]?.key);
  return (
    <ul className="mt-10 space-y-14 lg:mt-14 lg:grid lg:grid-cols-12 lg:grid-rows-[repeat(5,auto)_1fr] lg:gap-x-12 lg:space-y-0">
      {questions.map(({ key, question, figure }) => {
        const active = key === shown;
        return (
          <li key={key} className="lg:contents">
            <div
              className={cn(
                "relative lg:col-span-4 lg:col-start-1 lg:border-t lg:pt-5 lg:pb-7",
                active ? "lg:border-foreground" : "lg:border-divider",
              )}
            >
              <h3 className="text-xl leading-7 font-semibold lg:text-xl lg:leading-7">
                <span className="lg:hidden">{question}</span>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setShown(key)}
                  className={cn(
                    "hidden text-start after:absolute after:inset-0 hover:text-foreground focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring lg:inline",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {question}
                </button>
              </h3>
            </div>
            <div
              className={cn(
                "mt-5 lg:col-span-8 lg:col-start-5 lg:row-span-6 lg:row-start-1 lg:mt-0",
                !active && "lg:invisible",
              )}
            >
              {figure}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
