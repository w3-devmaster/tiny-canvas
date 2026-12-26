/** [x, y, direction in degrees] of a stroke's starting point; 0 points right, 90 points down. */
export type Start = readonly [x: number, y: number, angle: number];

/** Dotted guide path(s) with a green start dot and a small direction arrow beside each stroke. */
export const guide = (d: string, starts: readonly Start[]) =>
  `<path d="${d}" fill="none" stroke="#A9ADBD" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 34"/>` +
  starts
    .map(
      ([x, y, angle]) =>
        `<g transform="translate(${x} ${y}) rotate(${angle})"><circle r="24" fill="#5BBF8A"/>` +
        `<path d="M44 -20L66 0L44 20" fill="none" stroke="#5BBF8A" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></g>`,
    )
    .join("");
