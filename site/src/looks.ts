import type { CSSProperties } from 'react';

/** Each card in its own site's default look: colours, wordmark font, corners, and rule, from that app's theme.css. */
export const LOOKS: Record<string, { card: CSSProperties; title: CSSProperties; accent: string }> = {
  NFL: {
    card: { background: '#0b1018', color: '#eef2f6', borderColor: '#2a3444', borderRadius: 14 },
    title: { fontFamily: "'Barlow Condensed'", fontWeight: 700 },
    accent: '#ff8a3d',
  },
  NCAAF: {
    card: { background: '#fffcf5', color: '#2b1a12', borderColor: '#cdbda3', borderRadius: 3, borderTop: '6px double #b8481a' },
    title: { fontFamily: "'Graduate'", fontWeight: 400 },
    accent: '#b8481a',
  },
  NBA: {
    card: { background: '#191918', color: '#edebe6', borderColor: '#3a3937', borderRadius: 0 },
    title: { fontFamily: "'Anton'", fontWeight: 400 },
    accent: '#ff5a4a',
  },
  MLB: {
    card: { background: '#ece2ca', color: '#14213d', borderColor: '#14213d', borderRadius: 0, borderTop: '5px double #14213d' },
    title: { fontFamily: "'Roboto Slab'", fontWeight: 700 },
    accent: '#b8202b',
  },
  NHL: {
    card: { background: '#ffffff', color: '#0b1f3a', borderColor: '#b8c4d6', borderRadius: 8, borderTop: '4px solid #5f7aa6' },
    title: { fontFamily: "'Saira Condensed'", fontWeight: 700 },
    accent: '#13336b',
  },
  MLS: {
    card: { background: '#0c1a13', color: '#eef6ef', borderColor: '#b5e550', borderRadius: 14 },
    title: { fontFamily: "'Big Shoulders Display'", fontWeight: 800 },
    accent: '#b5e550',
  },
};
