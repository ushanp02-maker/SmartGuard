import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

export function Shield({
  size = 52,
  light = false,
}: {
  size?: number;
  light?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path
        d="M32 4 55 13V30C55 44 45 54 32 60 19 54 9 44 9 30V13Z"
        fill={light ? colors.white : colors.red}
      />
      <Path
        d="M17 32H24L28 22 35 42 40 32H47"
        fill="none"
        stroke={light ? colors.red : colors.white}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function Illustration({
  kind = 'phone',
}: {
  kind?: 'phone' | 'assistant' | 'charging';
}) {
  return (
    <Svg
      width="100%"
      height={184}
      viewBox="0 0 300 184"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path
        d="M32 103C19 54 68 22 116 31 161 42 163 11 216 21 272 37 297 104 265 140 226 177 174 153 129 170 80 191 44 153 32 103Z"
        fill={colors.rose}
      />
      <Circle cx={66} cy={58} r={12} fill={colors.yellow} />
      <Circle cx={228} cy={128} r={18} fill={colors.yellow} />
      <Path
        d="M232 48v19m-9-9h18M58 122v15m-8-8h16"
        stroke={colors.red}
        strokeWidth={3}
        strokeLinecap="round"
      />
      {kind === 'assistant' ? (
        <>
          <Path d="M150 52V37" stroke={colors.inkRed} strokeWidth={5} />
          <Circle cx={150} cy={33} r={7} fill={colors.yellow} />
          <Rect
            x={93}
            y={50}
            width={114}
            height={84}
            rx={31}
            fill={colors.red}
          />
          <Rect
            x={106}
            y={68}
            width={88}
            height={49}
            rx={19}
            fill={colors.white}
          />
          <Circle cx={132} cy={88} r={4} fill={colors.ink} />
          <Circle cx={168} cy={88} r={4} fill={colors.ink} />
          <Path
            d="M143 98q7 9 14 0"
            fill="none"
            stroke={colors.ink}
            strokeWidth={3}
            strokeLinecap="round"
          />
          <Path
            d="M115 147q35-18 70 0"
            stroke={colors.red}
            strokeWidth={9}
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <Rect
            x={112}
            y={17}
            width={77}
            height={148}
            rx={19}
            fill={colors.red}
          />
          <Rect
            x={119}
            y={24}
            width={63}
            height={134}
            rx={14}
            fill={colors.white}
          />
          <Rect
            x={139}
            y={32}
            width={23}
            height={4}
            rx={2}
            fill={colors.inkRed}
          />
          {kind === 'charging' ? (
            <Path
              d="M157 58 132 97h16l-5 27 24-41h-15Z"
              fill={colors.yellow}
              stroke={colors.inkRed}
              strokeWidth={2}
            />
          ) : (
            <Path
              d="M150 62 173 72v17q0 19-23 29-23-10-23-29V72Z"
              fill={colors.red}
            />
          )}
          {kind === 'phone' && (
            <Path
              d="M134 88h8l4-9 7 19 5-10h8"
              fill="none"
              stroke={colors.white}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          )}
          <Path
            d="M140 146h21"
            stroke={colors.rose}
            strokeWidth={4}
            strokeLinecap="round"
          />
        </>
      )}
    </Svg>
  );
}

export function Wave() {
  return (
    <Svg
      width="100%"
      height={240}
      viewBox="0 0 390 240"
      preserveAspectRatio="none"
    >
      <Path
        d="M0 0H390V155C323 129 270 238 187 225 97 211 64 176 0 212Z"
        fill={colors.red}
      />
      <Path
        d="M0 191c78-28 123 23 187 34C106 226 83 213 0 237Z"
        fill={colors.yellow}
      />
    </Svg>
  );
}

export function Icon({
  name,
  color = colors.ink,
  size = 23,
}: {
  name: string;
  color?: string;
  size?: number;
}) {
  const paths: Record<string, string> = {
    Home: 'M3 11 12 3l9 8v9H4V11m5 9v-6h6v6',
    Monitor: 'M3 12h4l3-7 4 14 3-7h4',
    'AI Insights': 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z',
    History: 'M4 8V3m0 5h5m-5 0a9 9 0 1 1-1 9m9-10v5l4 2',
    Settings: 'M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-7 2v4',
    Bell: 'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5Zm5 3h4',
    Battery: 'M3 7h16v10H3Zm16 3h2v4h-2M6 10h8v4H6Z',
    Charging: 'M13 2 5 13h6l-1 9 9-12h-6Z',
    Thermal: 'M10 13V5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0Zm2 3v2',
    Memory:
      'M5 5h14v14H5Zm4 4h6v6H9ZM8 2v3m8-3v3M8 19v3m8-3v3M2 8h3m-3 8h3m14-8h3m-3 8h3',
    Storage: 'M4 5h16v14H4Zm0 9h16m-12 2h1',
    Forward: 'm9 5 7 7-7 7',
    Refresh: 'M20 7v5h-5m5 0a8 8 0 1 0-2 6',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={paths[name] ?? paths.Monitor}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
