/*
  The dumbbell loader's shape, shared by DumbbellLoader.vue and the splash
  that vite.config.ts writes into index.html, so both draw the same thing.
  It imports nothing, as the Vite config loads it too.
*/

/*
  A dumbbell on a dot grid, laid out flat and turned 45 degrees like the app
  icon, worked out once from the design's reference. Each dot is its x and y,
  then how high it sits, 0 at the bottom plate and 1 at the top.
*/
export const VIEW_BOX = "-71.64 -71.64 143.28 143.28";
export const DOTS: readonly (readonly [number, number, number])[] = [
  [-42.43, -56.57, 0.944], [-49.5, -49.5, 0.889], [-56.57, -42.43, 0.833],
  [-21.21, -63.64, 1], [-28.28, -56.57, 0.944], [-35.36, -49.5, 0.889], [-42.43, -42.43, 0.833],
  [-49.5, -35.36, 0.778], [-56.57, -28.28, 0.722], [-63.64, -21.21, 0.667],
  [-14.14, -56.57, 0.944], [-21.21, -49.5, 0.889], [-28.28, -42.43, 0.833], [-35.36, -35.36, 0.778],
  [-42.43, -28.28, 0.722], [-49.5, -21.21, 0.667], [-56.57, -14.14, 0.611],
  [-28.28, -28.28, 0.722], [-21.21, -21.21, 0.667], [-14.14, -14.14, 0.611], [-7.07, -7.07, 0.556],
  [0, 0, 0.5], [7.07, 7.07, 0.444], [14.14, 14.14, 0.389], [21.21, 21.21, 0.333], [28.28, 28.28, 0.278],
  [56.57, 14.14, 0.389], [49.5, 21.21, 0.333], [42.43, 28.28, 0.278], [35.36, 35.36, 0.222],
  [28.28, 42.43, 0.167], [21.21, 49.5, 0.111], [14.14, 56.57, 0.056],
  [63.64, 21.21, 0.333], [56.57, 28.28, 0.278], [49.5, 35.36, 0.222], [42.43, 42.43, 0.167],
  [35.36, 49.5, 0.111], [28.28, 56.57, 0.056], [21.21, 63.64, 0],
  [56.57, 42.43, 0.167], [49.5, 49.5, 0.111], [42.43, 56.57, 0.056],
];
/** x, y, width and height of each column, laid out flat, 2 wider than the dots all round */
export const RECTS: readonly (readonly [number, number, number, number])[] = [
  [-77, -17, 14, 34], [-67, -37, 14, 74], [-57, -37, 14, 74], [-47, -7, 94, 14],
  [43, -37, 14, 74], [53, -37, 14, 74], [63, -17, 14, 34],
];

/**
 * The loader's SVG as markup, for the splash in index.html. It must draw what
 * DumbbellLoader.vue's template draws, which a test checks.
 */
export function dumbbellSvg(size: number): string {
  const rects = RECTS.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2"></rect>`).join("");
  const dots = DOTS.map(([cx, cy, y]) => `<circle cx="${cx}" cy="${cy}" r="4.3" style="--y: ${y};"></circle>`).join("");
  return (
    `<svg class="pk-loader" viewBox="${VIEW_BOX}" width="${size}" height="${size}" aria-hidden="true">` +
    `<g transform="rotate(45)"><g class="fill">${rects}</g></g>${dots}</svg>`
  );
}
