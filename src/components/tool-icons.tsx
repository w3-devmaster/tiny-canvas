import type { ReactNode } from "react";
import type { StickerId, ToolId } from "@/engine/types";

const INK = "#2e2a3b";

/** Drawing tools standing tip-up; `color` paints the part that leaves the mark. */
export function ToolIcon({ tool, color }: { tool: ToolId; color: string }) {
  const art: Record<ToolId, ReactNode> = {
    pencil: (<>
      <path d="M17 44V20l7-15 7 15v24z" fill="#ffd45c" />
      <path d="M17 20l7-15 7 15-3.5 2.5L24 20l-3.5 2.5z" fill="#fbe3c4" />
      <path d="M21.2 11 24 5l2.8 6z" fill={color} />
      <path d="M24 21v23" />
    </>),
    marker: (<>
      <path d="M19.5 13 28.5 7v8h-9z" fill={color} />
      <path d="M17 15h14v8H17z" fill="#fff" />
      <path d="M14 23h20v21H14z" fill={color} />
      <path d="M14 34h20" />
    </>),
    crayon: (<>
      <path d="M20 14c0-8 8-8 8 0l3 6H17z" fill={color} />
      <path d="M15 20h18v24H15z" fill={color} />
      <path d="M15 26h18v11H15z" fill="#fff" />
      <path d="M19 31.5c2-2 3 2 5 0s3 2 5 0" />
    </>),
    brush: (<>
      <path d="M24 4c5 6 7 9 7 13 0 3-2 5-3 6h-8c-1-1-3-3-3-6 0-4 2-7 7-13z" fill={color} />
      <path d="M19 23h10v7H19z" fill="#d6dbe6" />
      <path d="M20 30h8l-1.5 14h-5z" fill="#ee9d5b" />
    </>),
    fill: (<>
      <path d="M8 24 24 9l16 15-15 17a4 4 0 0 1-6 0z" fill="#d6dbe6" />
      <path d="M8 24c9-5 20 5 32 0L25 41a4 4 0 0 1-6 0z" fill={color} />
      <path d="M24 9c-3-5-9-3-8 2l1 5" fill="none" />
      <path d="M42 30c3 5 4 7 4 9a4 4 0 0 1-8 0c0-2 1-4 4-9z" fill={color} />
    </>),
    eraser: (<>
      <path d="M13 20c0-10 22-10 22 0z" fill="#ff9fb8" />
      <path d="M13 20h22v5H13z" fill="#ff9fb8" />
      <path d="M12 25h24v19H12z" fill="#7fb4ee" />
      <path d="M12 32h24" stroke="#fff" />
      <path d="M12 25h24v19H12z" fill="none" />
    </>),
    sticker: (<>
      <path d="M8 13a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v17L30 40H13a5 5 0 0 1-5-5z" fill="#fff" />
      <path d="m24 13 3.2 6.5 7 1-5 5 1.2 7.2L24 29.3l-6.4 3.4 1.2-7.2-5-5 7-1z" fill={color} />
      <path d="M40 30h-6a4 4 0 0 0-4 4v6z" fill="#d6dbe6" />
    </>),
  };
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      {art[tool]}
    </svg>
  );
}

export function StickerIcon({ id, color }: { id: StickerId; color: string }) {
  const art: Record<StickerId, ReactNode> = {
    heart: <path d="M24 41C10 31 5 24 5 17 5 8 18 4 24 14 30 4 43 8 43 17c0 7-5 14-19 24z" />,
    star: <path d="m24 5 5.8 12 13.2 1.8-9.6 9.2 2.4 13L24 34.7 12.2 41l2.4-13L5 18.8 18.2 17z" />,
    circle: <circle cx="24" cy="24" r="18" />,
    flower: (<>
      {[0, 60, 120, 180, 240, 300].map((a) => <circle key={a} cx="24" cy="12" r="7.5" transform={`rotate(${a} 24 24)`} />)}
      <circle cx="24" cy="24" r="6.5" fill="#fff" />
    </>),
    cloud: <path d="M13 37a9 9 0 0 1-1-18 12 12 0 0 1 22-3 10.5 10.5 0 0 1 2 21z" />,
    smiley: (<>
      <circle cx="24" cy="24" r="18" />
      <path d="M15 28c3 7 15 7 18 0" fill="none" />
      <path d="M18 19v1M30 19v1" strokeWidth="4.5" />
    </>),
  };
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" fill={color} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
      {art[id]}
    </svg>
  );
}
