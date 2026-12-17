import { useEffect, useState } from "react";
import { fetchComplaintImage } from "../../api";

export default function PrivateImage({ src, alt = "", ...props }) {
  const [objectUrl, setObjectUrl] = useState("");

  useEffect(() => {
    let active = true;
    let localUrl;
    setObjectUrl("");
    fetchComplaintImage(src)
      .then((blob) => {
        localUrl = URL.createObjectURL(blob);
        if (active) setObjectUrl(localUrl);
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
