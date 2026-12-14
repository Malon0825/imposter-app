import { Icon } from "./icons";

export function PawStamp() {
  return (
    <div className="paw-stamp" aria-hidden="true">
      <svg
        viewBox="0 0 200 150"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
      >
        <path d="m22 104-15-8m17 24-15 8m169-24 15-8m-17 24 15 8" />
      </svg>
      <Icon name="paw" size={140} />
    </div>
  );
}
