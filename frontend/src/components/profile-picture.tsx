import { useState } from "react";
import { apiUrl } from "@/lib/api";
import { useSession } from "@/auth/session";

export function ProfilePicture({ size }: { size: number }) {
  const { session, pictureVersion } = useSession();
  const [failedUrl, setFailedUrl] = useState("");
  if (!session) return null;

  const url = apiUrl(
    session.base,
    `/users/${session.user.id}/profile-picture?size=${size}&v=${pictureVersion}`,
  );
  if (failedUrl === url) return session.user.username.charAt(0).toUpperCase();

  return (
    <img
      className="size-full object-cover"
      src={url}
      alt=""
      onError={() => setFailedUrl(url)}
    />
  );
}
