"use client";

import { useState } from "react";
import SectionIcon from "./section-icon";

export default function ProfileAvatar({ src }: { src?: string | null }) {
  const [failed, setFailed] = useState<string>();
  return <span className="profile-avatar" aria-hidden="true">
    {src && failed !== src ? <img src={src} alt="" width="80" height="80" onError={() => setFailed(src)} />
      : <SectionIcon name="profile" />}
  </span>;
}
