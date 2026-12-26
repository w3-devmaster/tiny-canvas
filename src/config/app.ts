/** Product identity lives here only. The web manifest is generated from it. */
export const APP = {
  name: "TinyCanvas",
  shortName: "TinyCanvas",
  description: "วาดรูปและระบายสีสำหรับเด็ก ใช้ได้แม้ไม่มีอินเทอร์เน็ต",
  themeColor: "#FFF8EC",
  backgroundColor: "#FFF8EC",
} as const;

/** "" at the domain root, otherwise e.g. "/tiny-canvas". Set by next.config.ts. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
