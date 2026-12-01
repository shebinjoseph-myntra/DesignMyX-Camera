/** A real playing video track is required; an idle canvas or a running flag alone is insufficient. */
export function canCaptureVideo(video, state) {
  if (!state?.running || state.starting || !video || video.paused || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return false;
  const tracks = video.srcObject?.getVideoTracks?.() || [];
  return tracks.some(track => track.readyState === "live" && track.enabled !== false && !track.muted);
}
