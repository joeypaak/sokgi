import Svg, { Path } from 'react-native-svg';
import { useTheme } from './ui';

const arch = 'M 26 38 H 182 V 86 H 74 V 146 H 26 Z';
const pillar = 'M 182 38 H 230 V 146 H 182 Z';
const arc =
  'M 60.12 186.12 A 96 96 0 0 1 195.88 186.12 L 161.94 220.06 A 48 48 0 0 0 94.06 220.06 Z';

// Full-colour mark on light surfaces; the brand's mono cut on dark ones,
// where the plum arc and rust arch lose contrast.
export function Logo({ size = 26 }: { size?: number }) {
  const { color, isDark } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256" accessible={false}>
      <Path d={arch} fill={isDark ? color.text : '#8F3B2E'} />
      <Path d={pillar} fill={isDark ? color.text : '#C98A42'} />
      <Path d={arc} fill={isDark ? color.text : '#5B4B5E'} />
    </Svg>
  );
}
