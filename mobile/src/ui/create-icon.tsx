import type { ComponentType } from "react";
import Svg, { Circle, Path } from "react-native-svg";
import { iconGrid, iconLine, type IconShape } from "@/components/icons/shapes";

interface NativeIconProps {
  size?: number;
  color?: string;
}

/**
 * Stands for `src/components/icons/create-icon` in the app (see `metro.config.js`): the same shapes,
 * drawn by react-native-svg. Use them through `Icon`, which gives size and color.
 */
export function createIcon(
  name: string,
  shapes: readonly IconShape[],
): ComponentType<NativeIconProps> {
  function NativeIcon({ size = iconGrid, color = "black" }: NativeIconProps) {
    return (
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${iconGrid} ${iconGrid}`}
        fill="none"
        stroke={color}
        strokeWidth={iconLine}
        strokeLinecap="round"
        strokeLinejoin="round"
        accessible={false}
      >
        {shapes.map((shape, index) => {
          const paint = shape.solid ? { fill: color, stroke: "none" } : {};
          return "circle" in shape ? (
            <Circle
              key={index}
              cx={shape.circle[0]}
              cy={shape.circle[1]}
              r={shape.circle[2]}
              {...paint}
            />
          ) : (
            <Path key={index} d={shape.path} {...paint} />
          );
        })}
      </Svg>
    );
  }
  NativeIcon.displayName = `${name}Icon`;
  return NativeIcon;
}
