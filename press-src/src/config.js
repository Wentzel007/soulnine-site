// The press kit still contains [placeholder] markers, so search engines must
// ignore /press. This is the only switch: set `noindex` to false once the
// placeholders are filled in. Base.astro reads it and omits the robots tag.
export const noindex = true;
