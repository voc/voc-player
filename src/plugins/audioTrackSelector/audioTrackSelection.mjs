export function trackLabel(track, tracks) {
  const language = track.lang || track.language;
  const name = track.name || track.label;
  if (language && name && tracks.filter((item) => (item.lang || item.language) === language).length > 1)
    return name;
  return language || name;
}

export function findPreferredTrack(tracks, { channel, language }) {
  const indexed = Number.isInteger(channel) && channel >= 0 ? tracks[channel] : undefined;
  if (indexed) return indexed;
  if (!language) return undefined;
  return tracks.find((track) => typeof track === "string" ? track === language :
    track.lang === language || track.language === language || track.name === language || track.label === language);
}
