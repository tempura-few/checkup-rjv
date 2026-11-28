// ไอคอนเส้น (stroke) ใช้สี currentColor — ใส่บนพื้นสีไหนก็เห็นชัด ตราบใดที่กำหนดสีตัวอักษรให้คอนทราสต์กับพื้น
import type { ReactNode } from "react";

function Svg({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export type IconName = "dashboard" | "stethoscope" | "database" | "plug" | "process" | "report" | "building" | "logout" | "pulse" | "chart" | "users" | "search" | "download" | "filter" | "print" | "clip" | "lock" | "clock" | "check" | "upload" | "pencil" | "trash" | "alert" | "refresh";

export function Icon({ name, size }: { name: IconName; size?: number }) {
  switch (name) {
    case "users":
      return (
        <Svg size={size}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
          <circle cx="17.5" cy="9" r="2.5" />
          <path d="M17 14.2c2.6.2 4.5 2 4.5 4.8" />
        </Svg>
      );
    case "search":
      return (
        <Svg size={size}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-4-4" />
        </Svg>
      );
    case "download":
      return (
        <Svg size={size}>
          <path d="M12 4v11" />
          <path d="m7 11 5 5 5-5" />
          <path d="M5 20h14" />
        </Svg>
      );
    case "filter":
      return (
        <Svg size={size}>
          <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
        </Svg>
      );
    case "print":
      return (
        <Svg size={size}>
          <path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/>
        </Svg>
      );
    case "clip":
      return (
        <Svg size={size}>
          <path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4L14 7.5"/>
        </Svg>
      );
    case "lock":
      return (
        <Svg size={size}>
          <rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>
        </Svg>
      );
    case "clock":
      return (
        <Svg size={size}>
          <circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>
        </Svg>
      );
    case "check":
      return (
        <Svg size={size}>
          <circle cx="12" cy="12" r="8.5"/><path d="m8.2 12.3 2.7 2.7 5-5.4"/>
        </Svg>
      );
    case "upload":
      return (
        <Svg size={size}>
          <path d="M12 16V4.5"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>
        </Svg>
      );
    case "pencil":
      return (
        <Svg size={size}>
          <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="m14.5 6.5 3 3"/>
        </Svg>
      );
    case "trash":
      return (
        <Svg size={size}>
          <path d="M4.5 7h15"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/>
        </Svg>
      );
    case "alert":
      return (
        <Svg size={size}>
          <path d="M12 3.8 21 19.5H3z"/><path d="M12 10v4.2"/><path d="M12 17h.01"/>
        </Svg>
      );
    case "refresh":
      return (
        <Svg size={size}>
          <path d="M20 11a8 8 0 0 0-14-4.5L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14 4.5L20 15"/><path d="M20 20v-5h-5"/>
        </Svg>
      );
    case "chart":
      return (
        <Svg size={size}>
          <path d="M4 20V10" />
          <path d="M10 20V4" />
          <path d="M16 20v-7" />
          <path d="M22 20H2" />
        </Svg>
      );
    case "dashboard":
      return (
        <Svg size={size}>
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
        </Svg>
      );
    case "stethoscope":
      return (
        <Svg size={size}>
          <path d="M6 3.5v5a4 4 0 0 0 8 0v-5" />
          <path d="M10 12.5v1.5a5 5 0 0 0 10 0v-1.5" />
          <circle cx="20" cy="11" r="2" />
          <path d="M4.5 3.5h3M12.5 3.5h3" />
        </Svg>
      );
    case "database":
      return (
        <Svg size={size}>
          <ellipse cx="12" cy="6" rx="7.5" ry="3" />
          <path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6" />
          <path d="M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
        </Svg>
      );
    case "plug":
      return (
        <Svg size={size}>
          <path d="M9 3v5M15 3v5" />
          <path d="M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0z" />
          <path d="M12 17v4" />
        </Svg>
      );
    case "process":
      return (
        <Svg size={size}>
          <path d="M20 11.5A8 8 0 0 0 5.6 7" />
          <path d="M5 3.5V7.5H9" />
          <path d="M4 12.5A8 8 0 0 0 18.4 17" />
          <path d="M19 20.5v-4h-4" />
        </Svg>
      );
    case "report":
      return (
        <Svg size={size}>
          <path d="M6.5 3h8l4 4v14h-12z" />
          <path d="M14.5 3v4h4" />
          <path d="M9.5 12.5h6M9.5 16h6" />
        </Svg>
      );
    case "building":
      return (
        <Svg size={size}>
          <rect x="5" y="3.5" width="14" height="17" rx="2" />
          <path d="M9 8h2M13 8h2M9 12h2M13 12h2" />
          <path d="M10 20.5v-4h4v4" />
        </Svg>
      );
    case "logout":
      return (
        <Svg size={size}>
          <path d="M10 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h4" />
          <path d="M15 8l4 4-4 4M19 12H9.5" />
        </Svg>
      );
    case "pulse":
      return (
        <Svg size={size}>
          <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />
        </Svg>
      );
  }
}

/** ไอคอนแทรกในข้อความ (แทนอิโมจิ) */
export function Ico({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <span className="mr-1.5 inline-block align-[-3px]">
      <Icon name={name} size={size} />
    </span>
  );
}
