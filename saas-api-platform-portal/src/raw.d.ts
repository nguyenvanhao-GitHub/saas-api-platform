/** A file imported with `?raw` is its text (see the rule in next.config.ts). */
declare module '*?raw' {
  const text: string;
  export default text;
}
