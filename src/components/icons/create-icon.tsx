import type { ComponentType } from "react";
import { iconGrid, iconLine, type IconShape } from "./shapes";

interface IconProps {
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}

/** What a component needs from an icon, whether it is ours or a lucide utility glyph. */
export type IconComponent = ComponentType<IconProps>;

export function createIcon(
  name: string,
  shapes: readonly IconShape[],
): IconComponent {
  function Icon({ className, "aria-hidden": hidden = true }: IconProps) {
    return (
      <svg
        viewBox={`0 0 ${iconGrid} ${iconGrid}`}
        width={iconGrid}
        height={iconGrid}
        fill="none"
        stroke="currentColor"
        strokeWidth={iconLine}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden={hidden}
        focusable="false"
        data-icon={name}
      >
        {shapes.map((shape, index) => {
          const paint = shape.solid
            ? { fill: "currentColor", stroke: "none" }
            : {};
          return "circle" in shape ? (
            <circle
              key={index}
              cx={shape.circle[0]}
              cy={shape.circle[1]}
              r={shape.circle[2]}
              {...paint}
            />
          ) : (
            <path key={index} d={shape.path} {...paint} />
          );
        })}
      </svg>
    );
  }
  Icon.displayName = `${name}Icon`;
  return Icon;
}
