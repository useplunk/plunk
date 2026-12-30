/*
 * Colours that are picked in code (a step type, a branch, an avatar) and so can't come from a class. Both
 * return the exact light value on a light page; `--tone-*` in globals.css shift them on a dark one.
 */

/** A saturated colour used for text, icons, lines and dots. */
export function ink(color: string): string {
  return `color-mix(in oklab, ${color} var(--tone-ink), #fff)`;
}

/** The same for syntax colours, which start much darker and need more lift to read. */
export function codeInk(color: string): string {
  return `color-mix(in oklab, ${color} var(--tone-code), #fff)`;
}

/** The pale fill behind an `ink`. On a dark page it is the surface, tinted with the colour itself. */
export function tint(color: string, light: string): string {
  return `color-mix(in oklab, ${light} var(--tone-tint), color-mix(in oklab, ${color} 22%, var(--color-white)))`;
}
