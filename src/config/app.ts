/** Product identity lives here only. The web manifest is generated from it. */
export const APP = {
  name: "TinyCanvas",
  shortName: "TinyCanvas",
  description: "วาดรูปและระบายสีสำหรับเด็ก ใช้ได้แม้ไม่มีอินเทอร์เน็ต",
  /** Public address, with a trailing slash. Facebook and LINE need absolute links. */
  url: "https://w3-devmaster.github.io/tiny-canvas/",
  share: {
    title: "TinyCanvas วาดรูป ระบายสี ฝึกลากเส้น สำหรับเด็ก เล่นฟรี",
    description: "ภาพระบายสี 120 ภาพ ฝึกลากเส้น ก–ฮ A–Z และ 0–9 เปิดแล้ววาดได้เลย ไม่ต้องสมัคร ไม่มีโฆษณา ใช้ได้ทั้งมือถือ แท็บเล็ต และคอมพิวเตอร์",
    imageAlt: "ภาพระบายสีรูปช้างและรถตุ๊กตุ๊ก พร้อมแบบฝึกลากเส้นตัว ก",
  },
  themeColor: "#FFF8EC",
  backgroundColor: "#FFF8EC",
} as const;

/** "" at the domain root, otherwise e.g. "/tiny-canvas". Set by next.config.ts. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
