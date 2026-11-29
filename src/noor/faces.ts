export type Expression = 'happy' | 'curious' | 'thinking' | 'surprised' | 'proud' | 'confused';

// Face shapes drawn on the robot's screen, in a 120x120 viewBox. Light strokes on a dark screen.
// There is deliberately no sad or disappointed face.
const L = 'stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"';
const F = 'fill="currentColor"';

export const FACES: Record<Expression, string> = {
  happy: `
    <circle cx="42" cy="48" r="7" ${F}/><circle cx="78" cy="48" r="7" ${F}/>
    <path d="M38 70 Q60 94 82 70" ${L}/>`,
  curious: `
    <circle cx="42" cy="50" r="9" ${F}/><circle cx="78" cy="46" r="12" ${F}/>
    <path d="M30 32 L52 36" ${L}/><path d="M66 24 L92 28" ${L}/>
    <circle cx="62" cy="82" r="5" ${F}/>`,
  thinking: `
    <path d="M32 50 Q42 42 52 50" ${L}/><path d="M68 50 Q78 42 88 50" ${L}/>
    <path d="M46 80 H74" ${L}/>
    <circle cx="94" cy="28" r="3.5" ${F}/><circle cx="102" cy="18" r="5" ${F}/>`,
  surprised: `
    <circle cx="42" cy="46" r="11" ${L}/><circle cx="78" cy="46" r="11" ${L}/>
    <circle cx="42" cy="46" r="4" ${F}/><circle cx="78" cy="46" r="4" ${F}/>
    <ellipse cx="60" cy="86" rx="9" ry="12" ${F}/>`,
  proud: `
    <path d="M30 54 Q42 38 54 54" ${L}/><path d="M66 54 Q78 38 90 54" ${L}/>
    <path d="M36 72 Q60 100 84 72 Z" ${F}/>
    <path d="M96 24 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" ${F}/>`,
  confused: `
    <circle cx="42" cy="50" r="7" ${F}/><circle cx="78" cy="50" r="7" ${F}/>
    <path d="M34 28 L52 34" ${L}/>
    <path d="M40 82 Q50 72 60 82 T80 82" ${L}/>`,
};
