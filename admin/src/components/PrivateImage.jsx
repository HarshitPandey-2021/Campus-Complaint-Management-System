import { useEffect, useState } from "react";
import { fetchAttachment } from "../api";

export default function PrivateImage({ src, alt = "", ...props }) {
  const [objectUrl, setObjectUrl] = useState("");

  useEffect(() => {
    let active = true;
    let localUrl;
    setObjectUrl("");
    fetchAttachment(src)
      .then((blob) => {
        localUrl = URL.createObjectURL(blob);
        if (active) setObjectUrl(localUrl);
        else URL.revokeObjectURL(localUrl);
      })
      .catch(() => {
        if (active) setObjectUrl("");
      });
    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [src]);

  return <img src={objectUrl || undefined} alt={alt} {...props} />;
}
