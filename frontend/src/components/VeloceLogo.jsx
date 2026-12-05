import React from "react";

const sizeMap = {
  sm: "size-8 rounded-lg",
  md: "size-11 rounded-xl",
  lg: "size-14 rounded-2xl",
};

const svgSizeMap = {
  sm: "size-4",
  md: "size-5",
  lg: "size-7",
};

export function VeloceLogo({ size = "sm", className = "" }) {
  return (
    <span
      className={`grid shrink-0 place-items-center bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 text-white shadow-[0_8px_24px_rgba(124,58,237,0.38),inset_0_1px_0_rgba(255,255,255,0.35)] ${
        sizeMap[size] || sizeMap.sm
      } ${className}`}
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={svgSizeMap[size] || svgSizeMap.sm}
        aria-hidden="true"
      >
        <path
          d="M5.5 7.5L14.2 25.5C14.95 27.05 17.05 27.05 17.8 25.5L26.5 7.5H21.2L16 18.6L10.8 7.5H5.5Z"
          fill="currentColor"
        />
        <path
          d="M16 4.5L18.4 9.5L16 12.2L13.6 9.5L16 4.5Z"
          fill="currentColor"
          fillOpacity="0.9"
        />
      </svg>
    </span>
  );
}
