import { useState } from "react";
import { USE_CUSTOM_IMAGES, VOICE_COLORS, voiceLabel } from "./voices";
import "./voiceAvatar.css";

interface VoiceAvatarProps {
  voice: string;
  playing: boolean;
  loading: boolean;
}

function VoiceAvatar({ voice, playing, loading }: VoiceAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const [from, to] = VOICE_COLORS[voice] ?? ["#6d5cf0", "#35d6b0"];
  const showImage = USE_CUSTOM_IMAGES && !imageFailed;
  const state = loading ? " loading" : playing ? " playing" : "";

  return (
    <div
      className={`voice-avatar${state}`}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      {showImage ? (
        <img src={`/voices/${voice}.png`} alt="" onError={() => setImageFailed(true)} />
      ) : (
        <>
          <span className="voice-avatar-letter">{voiceLabel(voice).charAt(0)}</span>
          <span className="voice-bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </>
      )}
    </div>
  );
}

export default VoiceAvatar;
