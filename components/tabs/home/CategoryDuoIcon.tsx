import React from "react";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

const S = "#1F2937";
const Y = "#FACC15";

export function CategoryDuoIcon({ categoryKey, size = 28 }: { categoryKey: string; size?: number }) {
  switch (categoryKey) {
    case "all":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path
            d="M8 10h16l1.5 16a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2L8 10Z"
            fill="#FFFFFF"
            stroke={S}
            strokeWidth={1.7}
          />
          <Path d="M12 10V8a4 4 0 0 1 8 0v2" stroke={S} strokeWidth={1.7} strokeLinecap="round" />
          <Path d="M12.5 14a3.5 3.5 0 0 0 7 0" fill={Y} stroke={S} strokeWidth={1.5} strokeLinecap="round" />
        </Svg>
      );
    case "fashion":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path
            d="M11 6l-5 3 2 5 3-1v13h10V13l3 1 2-5-5-3a5 5 0 0 1-10 0Z"
            fill="#FFFFFF"
            stroke={S}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <Rect x={11} y={21} width={10} height={5} fill={Y} stroke={S} strokeWidth={1.4} />
        </Svg>
      );
    case "mobiles":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Rect x={10} y={4} width={12} height={24} rx={2.5} fill="#FFFFFF" stroke={S} strokeWidth={1.7} />
          <Rect x={11} y={22} width={10} height={4} fill={Y} />
          <Circle cx={16} cy={7} r={0.9} fill={S} />
          <Line x1={14} y1={25} x2={18} y2={25} stroke={S} strokeWidth={1.4} strokeLinecap="round" />
        </Svg>
      );
    case "electronics":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Rect x={7} y={7} width={18} height={12} rx={1.5} fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
          <Path
            d="M5 22h22l1.5 3H3.5L5 22Z"
            fill={Y}
            stroke={S}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case "beauty":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path d="M13 11V6.5L19 4v7" fill={Y} stroke={S} strokeWidth={1.6} strokeLinejoin="round" />
          <Rect x={12} y={11} width={8} height={6} fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
          <Rect x={11} y={17} width={10} height={9} rx={1} fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
        </Svg>
      );
    case "home":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path d="M11 7h10l2 9H9l2-9Z" fill={Y} stroke={S} strokeWidth={1.6} strokeLinejoin="round" />
          <Line x1={16} y1={16} x2={16} y2={26} stroke={S} strokeWidth={1.7} />
          <Line x1={11} y1={26} x2={21} y2={26} stroke={S} strokeWidth={1.7} strokeLinecap="round" />
        </Svg>
      );
    case "appliances":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Rect x={5} y={7} width={22} height={15} rx={1.5} fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
          <Rect x={7} y={19} width={18} height={3} fill={Y} />
          <Line x1={16} y1={22} x2={16} y2={26} stroke={S} strokeWidth={1.7} />
          <Line x1={11} y1={26} x2={21} y2={26} stroke={S} strokeWidth={1.7} strokeLinecap="round" />
        </Svg>
      );
    case "grocery":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path d="M9 13l4-7M23 13l-4-7" stroke={S} strokeWidth={1.7} strokeLinecap="round" />
          <Path
            d="M5 13h22l-2.2 12a2 2 0 0 1-2 1.7H9.2a2 2 0 0 1-2-1.7L5 13Z"
            fill="#FFFFFF"
            stroke={S}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <Path d="M6.2 17h19.6l-.7 4H6.9l-.7-4Z" fill={Y} stroke={S} strokeWidth={1.3} />
          <Line x1={12} y1={17} x2={12} y2={24} stroke={S} strokeWidth={1.3} strokeLinecap="round" />
          <Line x1={16} y1={17} x2={16} y2={24} stroke={S} strokeWidth={1.3} strokeLinecap="round" />
          <Line x1={20} y1={17} x2={20} y2={24} stroke={S} strokeWidth={1.3} strokeLinecap="round" />
        </Svg>
      );
    case "food":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Rect x={11} y={5} width={10} height={4} rx={1} fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
          <Rect x={9} y={9} width={14} height={17} rx={2.5} fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
          <Rect x={9} y={14} width={14} height={6} fill={Y} stroke={S} strokeWidth={1.4} />
        </Svg>
      );
    case "sports":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path
            d="M21 5l6 6-11 11-6-6L21 5Z"
            fill="#FFFFFF"
            stroke={S}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <Line x1={10} y1={22} x2={6} y2={26} stroke={S} strokeWidth={2} strokeLinecap="round" />
          <Circle cx={9} cy={11} r={3.5} fill={Y} stroke={S} strokeWidth={1.5} />
        </Svg>
      );
    case "furniture":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path d="M8 14V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5" fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
          <Path
            d="M5 14h4v8h14v-8h4v10H5V14Z"
            fill={Y}
            stroke={S}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <Line x1={8} y1={24} x2={8} y2={27} stroke={S} strokeWidth={1.7} strokeLinecap="round" />
          <Line x1={24} y1={24} x2={24} y2={27} stroke={S} strokeWidth={1.7} strokeLinecap="round" />
        </Svg>
      );
    case "books":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Rect x={8} y={5} width={16} height={22} rx={2} fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
          <Rect x={8} y={5} width={4} height={22} rx={1} fill={Y} stroke={S} strokeWidth={1.6} />
          <Line x1={15} y1={11} x2={21} y2={11} stroke={S} strokeWidth={1.5} strokeLinecap="round" />
        </Svg>
      );
    case "pharmacy":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Rect x={6} y={9} width={20} height={16} rx={2} fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
          <Path d="M12 9V6.5A1.5 1.5 0 0 1 13.5 5h5A1.5 1.5 0 0 1 20 6.5V9" stroke={S} strokeWidth={1.6} />
          <Path d="M14 14h4v2h2v4h-2v2h-4v-2h-2v-4h2v-2Z" fill={Y} stroke={S} strokeWidth={1.3} />
        </Svg>
      );
    case "icecream":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path d="M11 15a5 5 0 0 1 10 0Z" fill={Y} stroke={S} strokeWidth={1.6} />
          <Path d="M11 15l5 12 5-12H11Z" fill="#FFFFFF" stroke={S} strokeWidth={1.6} strokeLinejoin="round" />
        </Svg>
      );
    case "hardware":
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Path d="M9 12a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0v-6Z" fill="#FFFFFF" stroke={S} strokeWidth={1.6} />
          <Path d="M16 10h6v8h-6v-8Z" fill={Y} stroke={S} strokeWidth={1.5} />
        </Svg>
      );
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
          <Circle cx={9} cy={22} r={3.5} fill={Y} stroke={S} strokeWidth={1.6} />
          <Circle cx={23} cy={22} r={3.5} fill={Y} stroke={S} strokeWidth={1.6} />
          <Path
            d="M12 22h8l3-9h-6l-2 5H9l2-7h5"
            stroke={S}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
  }
}
