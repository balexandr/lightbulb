// Where the phone downloads the briefing voice. A redirect, so the file can
// move without an app update; the app checks the file's fingerprint itself
// (utils/briefingVoice.ts).
const VOICE_FILE_URL = 'https://github.com/balexandr/lightbulb/releases/download/voice-v1/kokoro-af-heart-v1.xz';

export function GET(): Response {
  return new Response(null, { status: 302, headers: { Location: VOICE_FILE_URL } });
}
