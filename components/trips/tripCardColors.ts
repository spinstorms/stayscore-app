/**
 * The one trip card's colours (Trips screen, approved one-card design 12 Dec 2026): a warm cream card in light mode,
 * a deep warm grey one in dark mode; the Next up block is the same deep navy in both, like the Live Activity.
 */
export type TripCardColors = {
  card: string;
  border: string;
  ink: string;
  sub: string;
  muted: string;
  line: string;
  rowBg: string;
  btnBg: string;
  btnBorder: string;
  orange: string;
  deep: string;
  green: string;
  okBg: string;
  okText: string;
  warnBg: string;
  warnText: string;
  grabber: string;
  nextBg: string;
  nextInk: string;
  nextSub: string;
  nextKicker: string;
  dark: boolean;
};

export function tripCardColors(isDark: boolean): TripCardColors {
  return isDark
    ? {
        card: '#1C1A18',
        border: 'rgba(255,255,255,0.14)',
        ink: '#F5F2EC',
        sub: '#C2B9AD',
        muted: '#948B80',
        line: '#383029',
        rowBg: '#26221F',
        btnBg: '#2E2824',
        btnBorder: '#3F362F',
        orange: '#E8501A',
        deep: '#FF7A47',
        green: '#4ADE80',
        okBg: '#173123',
        okText: '#86EFAC',
        warnBg: '#3B2314',
        warnText: '#FCD34D',
        grabber: 'rgba(255,255,255,0.32)',
        nextBg: '#0F1922',
        nextInk: '#FFFFFF',
        nextSub: '#B8C1CA',
        nextKicker: '#F0915E',
        dark: true,
      }
    : {
        card: '#FBF8F3',
        border: 'rgba(232,80,26,0.22)',
        ink: '#1B1A17',
        sub: '#4A443C',
        muted: '#665D52',
        line: '#E7DDD0',
        rowBg: '#FFFFFF',
        btnBg: '#FFFFFF',
        btnBorder: '#E3DBD0',
        orange: '#E8501A',
        deep: '#C2410C',
        green: '#15803D',
        okBg: '#DCFCE7',
        okText: '#166534',
        warnBg: '#FEF3C7',
        warnText: '#92400E',
        grabber: 'rgba(27,26,23,0.25)',
        nextBg: '#14202B',
        nextInk: '#FFFFFF',
        nextSub: '#B8C1CA',
        nextKicker: '#F0915E',
        dark: false,
      };
}
