// Extra checks for the Mandarin confusions typical of each first language: a syllable whose target
// is `target` is called wrong, heard as `vs`, when vs takes more than `tau` of the two sounds'
// probability. Chosen on FLEURS dev and checked on FLEURS test by tools/zh-train/l1/ (see its
// README); a pair is kept only where it catches clearly more of the confusion without flagging
// native speakers. part: initial | final | tone.
export const L1_PAIRS = { vi: [], ja: [], en: [] };
