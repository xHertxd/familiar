import type { ReactNode } from "react";

export type AppIconName =
  | "arrow_back"
  | "arrow_downward"
  | "arrow_forward"
  | "arrow_upward"
  | "call"
  | "check_circle"
  | "chevron_right"
  | "close"
  | "cloud_off"
  | "dashboard"
  | "devices"
  | "event_note"
  | "face"
  | "favorite"
  | "fingerprint"
  | "graphic_eq"
  | "group"
  | "headphones"
  | "help_outline"
  | "home"
  | "laptop_mac"
  | "location_on"
  | "lock"
  | "logout"
  | "mail"
  | "map"
  | "mark_email_read"
  | "menu"
  | "mic"
  | "monitoring"
  | "moon"
  | "my_location"
  | "navigation"
  | "notifications"
  | "notifications_active"
  | "passkey"
  | "pause"
  | "person_add"
  | "phone_in_talk"
  | "photo_camera"
  | "photo_library"
  | "play_arrow"
  | "psychology_alt"
  | "radio_button_unchecked"
  | "record_voice_over"
  | "schedule"
  | "search"
  | "send"
  | "settings"
  | "shield_lock"
  | "shield_with_heart"
  | "snooze"
  | "stop"
  | "sun"
  | "swap_horiz"
  | "today"
  | "tune"
  | "turn_left"
  | "turn_right"
  | "upload"
  | "upload_file"
  | "verified_user"
  | "videocam_off"
  | "visibility"
  | "visibility_off"
  | "volume_off"
  | "volume_up"
  | "wb_twilight"
  | "wifi_off";

function renderIconPaths(name: AppIconName): ReactNode {
  switch (name) {
    case "arrow_back":
      return (
        <>
          <path d="M19 12H5" />
          <path d="m12 19-7-7 7-7" />
        </>
      );
    case "arrow_downward":
      return (
        <>
          <path d="M12 5v14" />
          <path d="m19 12-7 7-7-7" />
        </>
      );
    case "arrow_forward":
      return (
        <>
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </>
      );
    case "arrow_upward":
      return (
        <>
          <path d="M12 19V5" />
          <path d="m5 12 7-7 7 7" />
        </>
      );
    case "turn_left":
      return (
        <>
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5V20" />
        </>
      );
    case "turn_right":
      return (
        <>
          <path d="m15 14 5-5-5-5" />
          <path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5V20" />
        </>
      );
    case "chevron_right":
      return <path d="m9 18 6-6-6-6" />;
    case "close":
      return (
        <>
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </>
      );
    case "check_circle":
      return (
        <>
          <circle cx="12" cy="12" r="9.5" />
          <path d="m8.5 12.2 2.4 2.4 4.8-5" />
        </>
      );
    case "radio_button_unchecked":
      return <circle cx="12" cy="12" r="9.5" />;
    case "call":
      return (
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z" />
      );
    case "phone_in_talk":
      return (
        <>
          <path d="M15.05 5A5 5 0 0 1 19 8.95" />
          <path d="M15.05 1A9 9 0 0 1 23 8.94" />
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z" />
        </>
      );
    case "photo_camera":
      return (
        <>
          <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z" />
          <circle cx="12" cy="13" r="3.5" />
        </>
      );
    case "videocam_off":
      return (
        <>
          <path d="M10.66 6H14a2 2 0 0 1 2 2v2.34l1 1L22 8v8l-4-2.5V16" />
          <path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2" />
          <path d="m2 2 20 20" />
        </>
      );
    case "photo_library":
      return (
        <>
          <rect width="16" height="16" x="5" y="3" rx="2" />
          <path d="m5 15 4-4 3 3 4-5 5 5" />
          <path d="M2 8v11a2 2 0 0 0 2 2h11" />
        </>
      );
    case "face":
      return (
        <>
          <path d="M3 7V5a2 2 0 0 1 2-2h2" />
          <path d="M17 3h2a2 2 0 0 1 2 2v2" />
          <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
          <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
          <path d="M8 14s1.5 2 4 2 4-2 4-2" />
          <path d="M9 9h.01" />
          <path d="M15 9h.01" />
        </>
      );
    case "fingerprint":
      return (
        <>
          <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
          <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
          <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
          <path d="M2 12a10 10 0 0 1 18-6" />
          <path d="M2 16h.01" />
          <path d="M21.8 16c.2-2 .131-5.354 0-6" />
          <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
          <path d="M8.65 22c.21-.66.45-1.32.57-2" />
          <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
        </>
      );
    case "headphones":
      return (
        <>
          <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
        </>
      );
    case "mic":
      return (
        <>
          <rect width="6" height="11" x="9" y="2" rx="3" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <path d="M12 19v3" />
        </>
      );
    case "graphic_eq":
      return (
        <>
          <path d="M4 10v4" />
          <path d="M8 6v12" />
          <path d="M12 3v18" />
          <path d="M16 7v10" />
          <path d="M20 10v4" />
        </>
      );
    case "record_voice_over":
      return (
        <>
          <circle cx="9" cy="8" r="4" />
          <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
          <path d="M17.5 8.5a4 4 0 0 1 0 5" />
          <path d="M20 6a7.5 7.5 0 0 1 0 10" />
        </>
      );
    case "play_arrow":
      return <polygon points="7 4 20 12 7 20 7 4" fill="currentColor" strokeLinejoin="round" />;
    case "stop":
      return <rect width="12" height="12" x="6" y="6" rx="2" fill="currentColor" />;
    case "volume_up":
      return (
        <>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </>
      );
    case "volume_off":
      return (
        <>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="m22 9-6 6" />
          <path d="m16 9 6 6" />
        </>
      );
    case "notifications_active":
      return (
        <>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          <path d="M4 2C2.8 3.7 2 5.7 2 8" />
          <path d="M22 8c0-2.3-.8-4.3-2-6" />
        </>
      );
    case "schedule":
      return (
        <>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 7v5l3 2" />
        </>
      );
    case "snooze":
      return (
        <>
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2 2" />
          <path d="M5 3 2 6" />
          <path d="m22 6-3-3" />
        </>
      );
    case "today":
      return (
        <>
          <rect width="18" height="17" x="3" y="4" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
          <rect width="3.5" height="3.5" x="7" y="13.5" rx="0.5" fill="currentColor" stroke="none" />
        </>
      );
    case "wb_twilight":
      return (
        <>
          <path d="M12 4v3" />
          <path d="m5.2 9.2 2.1 2.1" />
          <path d="m18.8 9.2-2.1 2.1" />
          <path d="M2 16h20" />
          <path d="M7 16a5 5 0 0 1 10 0" />
          <path d="M6 20h12" />
        </>
      );
    case "lock":
      return (
        <>
          <rect width="16" height="11" x="4" y="10" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </>
      );
    case "mail":
      return (
        <>
          <rect width="20" height="16" x="2" y="4" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </>
      );
    case "shield_lock":
      return (
        <>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <rect width="6" height="5" x="9" y="11" rx="1" />
          <path d="M10.5 11V9.5a1.5 1.5 0 0 1 3 0V11" />
        </>
      );
    case "verified_user":
      return (
        <>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <path d="m9 12 2 2 4-4" />
        </>
      );
    case "devices":
      return (
        <>
          <rect width="12" height="18" x="6" y="3" rx="2" />
          <path d="M11 18h2" />
        </>
      );
    case "mark_email_read":
      return (
        <>
          <path d="M22 10.5V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
          <path d="m16 19 2 2 4-4" />
        </>
      );
    case "upload":
      return (
        <>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <path d="m17 8-5-5-5 5" />
          <path d="M12 3v12" />
        </>
      );
    case "upload_file":
      return (
        <>
          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2Z" />
          <path d="M14 2v6h6" />
          <path d="m12 18 0-6" />
          <path d="m9.5 14.5 2.5-2.5 2.5 2.5" />
        </>
      );
    case "wifi_off":
      return (
        <>
          <path d="M12 20h.01" />
          <path d="M8.5 16.429a5 5 0 0 1 7 0" />
          <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
          <path d="M19 12.859a10 10 0 0 0-2.007-1.523" />
          <path d="M2 8.82a15 15 0 0 1 4.177-2.643" />
          <path d="M22 8.82a15 15 0 0 0-11.288-3.764" />
          <path d="m2 2 20 20" />
        </>
      );
    case "cloud_off":
      return (
        <>
          <path d="m2 2 20 20" />
          <path d="M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193" />
          <path d="M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07" />
        </>
      );
    case "visibility":
      return (
        <>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      );
    case "visibility_off":
      return (
        <>
          <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
          <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
          <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
          <path d="m2 2 20 20" />
        </>
      );
    case "passkey":
      return (
        <>
          <circle cx="7.5" cy="15.5" r="4.5" />
          <path d="m21 2-9.6 9.6" />
          <path d="m15.5 7.5 3 3L22 7l-3-3" />
        </>
      );
    case "pause":
      return (
        <>
          <rect width="4" height="14" x="6" y="5" rx="1" fill="currentColor" stroke="none" />
          <rect width="4" height="14" x="14" y="5" rx="1" fill="currentColor" stroke="none" />
        </>
      );
    case "person_add":
      return (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <line x1="19" x2="19" y1="8" y2="14" />
          <line x1="22" x2="16" y1="11" y2="11" />
        </>
      );
    case "send":
      return (
        <>
          <path d="m22 2-7 20-4-9-9-4Z" />
          <path d="M22 2 11 13" />
        </>
      );
    case "menu":
      return (
        <>
          <line x1="4" x2="20" y1="6" y2="6" />
          <line x1="4" x2="20" y1="12" y2="12" />
          <line x1="4" x2="20" y1="18" y2="18" />
        </>
      );
    case "group":
      return (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      );
    case "event_note":
      return (
        <>
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M16 2v4" />
          <path d="M8 2v4" />
          <path d="M3 10h18" />
          <path d="M8 14h8" />
          <path d="M8 18h5" />
        </>
      );
    case "notifications":
      return (
        <>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </>
      );
    case "settings":
      return (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </>
      );
    case "monitoring":
      return (
        <>
          <path d="M3 3v18h18" />
          <path d="m7 14 4-4 3 3 5-6" />
        </>
      );
    case "tune":
      return (
        <>
          <line x1="4" x2="20" y1="7" y2="7" />
          <circle cx="9" cy="7" r="2" />
          <line x1="4" x2="20" y1="17" y2="17" />
          <circle cx="15" cy="17" r="2" />
        </>
      );
    case "help_outline":
      return (
        <>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <path d="M12 17h.01" />
        </>
      );
    case "logout":
      return (
        <>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" x2="9" y1="12" y2="12" />
        </>
      );
    case "swap_horiz":
      return (
        <>
          <path d="m17 3 4 4-4 4" />
          <path d="M21 7H7" />
          <path d="m7 21-4-4 4-4" />
          <path d="M3 17h14" />
        </>
      );
    case "home":
      return (
        <>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
          <path d="M9 21v-6h6v6" />
        </>
      );
    case "location_on":
      return (
        <>
          <path d="M12 21s7-5.3 7-11a7 7 0 1 0-14 0c0 5.7 7 11 7 11Z" />
          <circle cx="12" cy="10" r="2.5" />
        </>
      );
    case "my_location":
      return (
        <>
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
          <path d="M12 2v3" />
          <path d="M12 19v3" />
          <path d="M2 12h3" />
          <path d="M19 12h3" />
        </>
      );
    case "navigation":
      return <polygon points="3 11 22 2 13 21 11 13 3 11" />;
    case "map":
      return (
        <>
          <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6" />
          <line x1="9" x2="9" y1="3" y2="18" />
          <line x1="15" x2="15" y1="6" y2="21" />
        </>
      );
    case "search":
      return (
        <>
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </>
      );
    case "dashboard":
      return (
        <>
          <rect width="7" height="9" x="3" y="3" rx="1" />
          <rect width="7" height="5" x="14" y="3" rx="1" />
          <rect width="7" height="9" x="14" y="12" rx="1" />
          <rect width="7" height="5" x="3" y="16" rx="1" />
        </>
      );
    case "favorite":
      return (
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      );
    case "psychology_alt":
      return (
        <>
          <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
          <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z" />
          <path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4" />
        </>
      );
    case "shield_with_heart":
      return (
        <>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
          <path d="M14.5 9.5a1.8 1.8 0 0 0-2.5 0 1.8 1.8 0 0 0-2.5 0 1.9 1.9 0 0 0 0 2.6L12 14.5l2.5-2.4a1.9 1.9 0 0 0 0-2.6Z" />
        </>
      );
    case "laptop_mac":
      return (
        <>
          <rect width="16" height="11" x="4" y="4" rx="1.5" />
          <path d="M2 18h20" />
        </>
      );
    case "sun":
      return (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </>
      );
    case "moon":
      return <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />;
  }
}

type Props = {
  name: AppIconName;
  className?: string;
  strokeWidth?: number;
};

export function AppIcon({ name, className = "", strokeWidth = 2 }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`inline-block shrink-0 w-[1em] h-[1em] align-middle ${className}`.trim()}
    >
      {renderIconPaths(name)}
    </svg>
  );
}
