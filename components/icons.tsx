const P: Record<string, React.ReactNode> = {
  menu: <path d="M4 7h16M4 12h16M4 17h10" />, user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" /></>,
  home: <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />, search: <><circle cx="11" cy="11" r="7" /><path d="m20.5 20.5-4.4-4.4" /></>,
  library: <path d="M4 4v16M9 4v16M13.5 5l5 14.5" />, heart: <path d="M12 20.5S3.5 15.6 3.5 9.4A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.1-8.5 11.1z" />,
  play: <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none" />, pause: <path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor" stroke="none" />,
  prev: <path d="M19 5v14L8.5 12zM5 5h2v14H5z" fill="currentColor" stroke="none" />, next: <path d="M5 5v14l10.5-7zM17 5h2v14h-2z" fill="currentColor" stroke="none" />,
  back: <><path d="M4.5 12a7.5 7.5 0 1 0 2.6-5.7M7.5 2.8 7 6.6l3.8.4" /><text x="12.3" y="15.2" fontSize="7.5" fontWeight="700" textAnchor="middle" fill="currentColor" stroke="none">15</text></>,
  fwd: <><path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.7M16.5 2.8l.5 3.8-3.8.4" /><text x="11.7" y="15.2" fontSize="7.5" fontWeight="700" textAnchor="middle" fill="currentColor" stroke="none">15</text></>,
  shuffle: <path d="M3 7h3.5c4.5 0 6.5 10 11 10H21M3 17h3.5c1.6 0 2.9-1.2 4-2.9M13.4 9.8C14.6 8.2 15.900 7 17.500 7H21M18.500 4.500 21 7l-2.500 2.500M18.500 14.500 21 17l-2.500 2.500" />,
  repeat: <path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4" />, volume: <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11" />,
  mute: <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5" />, moon: <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z" />, sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400" /></>,
  queue: <path d="M4 6h16M4 11h16M4 16h8M16 14v6l5-3z" />, down: <path d="m5 9 7 7 7-7" />, right: <path d="m9 5 7 7-7 7" />, left: <path d="m15 5-7 7 7 7" />, x: <path d="M6 6l12 12M18 6 6 18" />,
  more: <path d="M12 5.500v.01M12 12v.01M12 18.500v.01" strokeWidth="3.500" />, plus: <path d="M12 5v14M5 12h14" />, share: <path d="M12 15V4M8 7.500 12 3.500l4 4M5 12v8h14v-8" />, folder: <path d="M3 6.500h6l2 2.500h10v10H3z" />, bell: <path d="M6 16V11a6 6 0 1 1 12 0v5l1.500 2h-15zM10 21h4" />, clock: <><circle cx="12" cy="12" r="8.500" /><path d="M12 7v5l3.500 2" /></>, full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />, trash: <path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13" />, check: <path d="m5 12.500 4.500 4.500L19 7" />, book: <path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" />,
};
P.mail = <path d="M3 5.5h18v13H3zM3.500 6.500 12 13l8.500-6.500" />;
export type IconName = keyof typeof P;
export const Icon = ({ name, size = 24, fill }: { name: string; size?: number; fill?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name]}</svg>
);
