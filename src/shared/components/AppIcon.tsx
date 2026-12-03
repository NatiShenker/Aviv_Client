import { useState } from "react";
import { APP_ICONS, type AppIconName } from "./appIcons";

const ICON_SIZE_PX = {
  small: 16,
  medium: 20,
  // לפני כותרת מסך (20px על שורה של 25)
  title: 28,
  large: 36,
} as const;

export type AppIconSize = keyof typeof ICON_SIZE_PX;

interface AppIconProps {
  name: AppIconName;
  size?: AppIconSize;
  className?: string;
}

/** אייקון דקורטיבי (מוסתר מקורא מסך). הטקסט הנגיש שייך לכפתור או לתווית שלידו */
export default function AppIcon({ name, size = "medium", className }: AppIconProps) {
  const source = APP_ICONS[name];
  const sizePx = ICON_SIZE_PX[size];

  if (typeof source === "string") {
    // key: החלפת קובץ מאפסת את מצב הטעינה
    return <ImageIcon key={source} url={source} sizePx={sizePx} className={className} />;
  }

  const IconComponent = source;
  // גודל דרך style, כי עיצובי MUI גוברים על מחלקות Tailwind
  return <IconComponent aria-hidden="true" className={className} style={{ fontSize: sizePx }} />;
}

interface ImageIconProps {
  url: string;
  sizePx: number;
  className?: string;
}

// קובץ מהאחסון שלא נטען משאיר ריבוע ריק באותו גודל, בלי סמל "תמונה שבורה", כדי שהפריסה סביבו לא תזוז
function ImageIcon({ url, sizePx, className }: ImageIconProps) {
  const [hasFailedToLoad, setHasFailedToLoad] = useState(false);

  if (hasFailedToLoad) {
    return (
      <span aria-hidden="true" className={className} style={{ display: "inline-block", width: sizePx, height: sizePx }} />
    );
  }

  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      width={sizePx}
      height={sizePx}
      className={className}
      onError={() => setHasFailedToLoad(true)}
    />
  );
}
