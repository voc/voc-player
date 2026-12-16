import test from "ava";
import { findPreferredTrack, trackLabel } from "../plugins/audioTrackSelector/audioTrackSelection.mjs";

const tracks = [
  { id: 0, lang: "original", name: "Native" },
  { id: 1, lang: "en", name: "Translated" },
  { id: 2, lang: "en", name: "Translated 2" },
];

test("channel takes precedence and addresses duplicate languages", (t) => {
  t.is(findPreferredTrack(tracks, { channel: 2, language: "original" }), tracks[2]);
  t.is(findPreferredTrack(tracks, { channel: 0 }), tracks[0]);
});

test("invalid or absent channel falls back to language or name", (t) => {
  for (const channel of [undefined, -1, 4, NaN, 1.5]) {
    t.is(findPreferredTrack(tracks, { channel, language: "en" }), tracks[1]);
  }
  t.is(findPreferredTrack(tracks, { language: "Translated 2" }), tracks[2]);
  t.is(findPreferredTrack(tracks, { channel: 4, language: "missing" }), undefined);
  t.is(findPreferredTrack([], { channel: 0 }), undefined);
});

test("native and DASH track representations are supported", (t) => {
  const native = [{ language: "deu", label: "Deutsch" }, { language: "fra", label: "French" }];
  t.is(findPreferredTrack(native, { language: "French" }), native[1]);
  t.is(findPreferredTrack(["deu", "fra"], { channel: 1 }), "fra");
  t.is(findPreferredTrack(["deu", "fra"], { language: "fra" }), "fra");
});

test("duplicate language tracks use distinct names in the menu", (t) => {
  t.is(trackLabel(tracks[0], tracks), "original");
  t.is(trackLabel(tracks[1], tracks), "Translated");
  t.is(trackLabel(tracks[2], tracks), "Translated 2");
  t.is(trackLabel({ label: "French" }, []), "French");
});
