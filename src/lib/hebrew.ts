export const NIQQUD_RE = /[\u0591-\u05BD\u05BF-\u05C7]/g;

export function stripNiqqud(s: string): string {
  return s.replace(NIQQUD_RE, '');
}

export function hasNiqqud(s: string): boolean {
  return /[\u05B0-\u05BC\u05C1\u05C2\u05C7]/.test(s);
}

export function isHebrew(s: string): boolean {
  return /[\u0590-\u05FF]/.test(s);
}

export function stripCantillation(s: string): string {
  return s.replace(/[\u0591-\u05AF\u05C0]/g, '');
}

const ADONAI = 'אֲדֹנָי';
const NAME_RE = /^([והבלכמש]{0,2})(יהוה|יי)$/;
const JOINER_RE = /(?<=[\u0590-\u05FF])[\u2011\u00AD](?=[\u0590-\u05FF])/g;
const SEPARATOR_RE = /(\s+|\u05BE)/;
const TRAIL_PUNCT_RE = /[.,:;!?"'()\u05F3\u05F4\u2013\u2014-]+$/;

export function speechText(he: string): string {
  return he
    .replace(JOINER_RE, '')
    .split(SEPARATOR_RE)
    .map((tok) => {
      if (!tok || SEPARATOR_RE.test(tok)) return tok;
      const trail = tok.match(TRAIL_PUNCT_RE)?.[0] ?? '';
      const core = trail ? tok.slice(0, tok.length - trail.length) : tok;
      const m = stripNiqqud(core).match(NAME_RE);
      return m ? m[1] + ADONAI + trail : tok;
    })
    .join('');
}
