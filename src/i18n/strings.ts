import type { Language } from "@/storage/types";
import type { AdultCategory, ColoringCategory, TraceCategory } from "@/content/types";
import type { Orientation, StickerId, ToolId } from "@/engine/types";

export interface Strings {
  draw: string; color: string; trace: string; myArt: string; savePicture: string;
  newDrawing: string; undo: string; redo: string; clear: string; menu: string; close: string; cancel: string;
  modes: string; tools: string; colors: string; customColor: string; brushSize: string; brushPreset: (n: number) => string;
  colorNames: readonly string[];
  tool: Record<ToolId, string>;
  sticker: Record<StickerId, string>;
  category: Record<ColoringCategory, string>;
  adultCategory: Record<AdultCategory, string>;
  morePictures: string; adultMode: string; adultHint: string; needsNetwork: string;
  mixTitle: string; hue: string; saturation: string; lightness: string; hexCode: string; shades: string; recentColors: string; useColor: string;
  traceCategory: Record<TraceCategory, string>;
  orientation: Record<Orientation, string>;
  chooseShape: string; choosePicture: string; chooseTrace: string;
  clearTitle: string; clearBody: string; clearConfirm: string;
  zoom: string; zoomWhole: string; zoomIn: string; zoomOut: string; movePaper: string;
  fullscreen: string; exitFullscreen: string; language: string;
  rename: string; renameTitle: string; nameLabel: string; ok: string; duplicate: string; copyName: (n: string) => string;
  remove: string; removeTitle: (n: string) => string; removeBody: string; removeConfirm: string;
  emptyGallery: string; loadingGallery: string; galleryFailed: string; retry: string; openNow: string; current: string;
  storageNote: string;
  share: string; download: string; preparing: string; exportFailed: string; exportHint: string;
  saveErrorQuota: string; saveErrorOther: string; openFailed: string; actionFailed: string;
  unsavedTitle: string; unsavedBody: string; unsavedLeave: string; unsavedStay: string;
  keepTitle: string; keepBodyNew: string; keepBodyChanged: string; keepRemember: string; keepKeep: string; keepDiscard: string; keepStay: string;
  askToKeep: string;
  saved: string; saving: string; notSaved: string; offlineReady: string;
  install: string; iosTitle: string; iosSteps: readonly string[];
  updateReady: string; updateNow: string; updateBlocked: string;
  loading: string; artboard: string;
}

export const STRINGS: Record<Language, Strings> = {
  th: {
    draw: "วาดภาพ", color: "ระบายสี", trace: "ลากตามเส้น", myArt: "ผลงานของฉัน", savePicture: "บันทึกรูปภาพ",
    newDrawing: "กระดาษใหม่", undo: "ย้อนกลับ", redo: "ทำซ้ำ", clear: "ล้างกระดาษ", menu: "เมนู", close: "ปิด", cancel: "ยกเลิก",
    modes: "เลือกวิธีเล่น", tools: "เครื่องมือ", colors: "สี", customColor: "เลือกสีเอง", brushSize: "ขนาดเส้น", brushPreset: (n) => `ขนาด ${n}`,
    colorNames: ["ดำ", "เทา", "เทาอ่อน", "ขาว", "น้ำตาลเข้ม", "น้ำตาล", "เนื้อ", "แดง", "แดงส้ม", "ส้ม", "เหลืองทอง", "เหลือง", "เขียวอ่อน", "เขียว", "เขียวเข้ม", "เขียวน้ำทะเล", "ฟ้าอ่อน", "ฟ้า", "น้ำเงิน", "กรมท่า", "ม่วงอ่อน", "ม่วง", "ชมพูอ่อน", "ชมพู"],
    tool: { pencil: "ดินสอ", marker: "เมจิก", crayon: "สีเทียน", brush: "พู่กัน", fill: "เทสี", eraser: "ยางลบ", sticker: "สติกเกอร์" },
    sticker: { heart: "หัวใจ", star: "ดาว", circle: "วงกลม", flower: "ดอกไม้", cloud: "ก้อนเมฆ", smiley: "หน้ายิ้ม" },
    category: { animals: "สัตว์", sea: "ทะเล", dinosaurs: "ไดโนเสาร์", vehicles: "ยานพาหนะ", nature: "ธรรมชาติ", space: "อวกาศ", food: "ของอร่อย", toys: "ของเล่น", people: "ผู้คน", thailand: "เมืองไทย" },
    adultCategory: { mandala: "มันดาลา", stars: "ดวงดาว", flowers: "ดอกไม้", wildlife: "สัตว์ป่า", ocean: "ใต้ทะเล", wings: "ปีกและขนนก", scenery: "ทิวทัศน์", buildings: "สถาปัตยกรรม", siam: "เมืองไทย", waterfalls: "น้ำตกและพงไพร" },
    morePictures: "ภาพเพิ่มเติม", adultMode: "โหมดผู้ใหญ่", adultHint: "ภาพลายเส้นละเอียด สร้างด้วย AI พร้อมเลือกสีได้ทุกเฉด", needsNetwork: "ภาพนี้ต้องใช้อินเทอร์เน็ตในการเปิดครั้งแรก",
    mixTitle: "ผสมสี", hue: "สี", saturation: "ความสด", lightness: "ความสว่าง", hexCode: "รหัสสี", shades: "ไล่เฉด", recentColors: "สีที่ใช้ล่าสุด", useColor: "ใช้สีนี้",
    traceCategory: { lines: "เส้น", shapes: "รูปร่าง", numbers: "ตัวเลข", thai: "ก ไก่", english: "A B C" },
    orientation: { landscape: "แนวนอน", portrait: "แนวตั้ง", square: "จัตุรัส" },
    chooseShape: "เลือกกระดาษ", choosePicture: "เลือกรูประบายสี", chooseTrace: "เลือกเส้นที่จะลาก",
    clearTitle: "ล้างกระดาษไหม?", clearBody: "สีที่วาดไว้จะหายไป ถ้าเปลี่ยนใจ กดย้อนกลับได้", clearConfirm: "ล้างเลย",
    zoom: "ขยายภาพ", zoomWhole: "ดูทั้งภาพ", zoomIn: "ขยายอีก", zoomOut: "ย่อลง", movePaper: "เลื่อนภาพ",
    fullscreen: "เต็มจอ", exitFullscreen: "ออกจากเต็มจอ", language: "ภาษา",
    rename: "เปลี่ยนชื่อ", renameTitle: "ตั้งชื่อผลงาน", nameLabel: "ชื่อผลงาน", ok: "ตกลง", duplicate: "ทำสำเนา", copyName: (n) => `${n} (สำเนา)`,
    remove: "ลบ", removeTitle: (n) => `ลบ “${n}” ไหม?`, removeBody: "ลบแล้วเอากลับมาไม่ได้", removeConfirm: "ลบเลย",
    emptyGallery: "ยังไม่มีผลงาน ลองวาดสักรูปสิ!", loadingGallery: "กำลังเปิด…", galleryFailed: "เปิดผลงานในเครื่องนี้ไม่ได้", retry: "ลองใหม่", openNow: "เปิด", current: "กำลังวาดอยู่",
    storageNote: "ผลงานเก็บไว้ในเครื่องนี้เท่านั้น ถ้าล้างข้อมูลเบราว์เซอร์หรือลบแอป ผลงานอาจหายไป รูปสำคัญให้กด “บันทึกรูปภาพ” เก็บไว้",
    share: "แชร์", download: "ดาวน์โหลด", preparing: "กำลังเตรียมรูป…", exportFailed: "ทำไฟล์รูปไม่สำเร็จ ลองอีกครั้งนะ", exportHint: "เก็บเป็นไฟล์ PNG",
    saveErrorQuota: "พื้นที่ในเครื่องเต็ม รูปนี้ยังไม่ถูกเก็บ", saveErrorOther: "เก็บรูปนี้ในเครื่องไม่ได้", openFailed: "เปิดผลงานนี้ไม่ได้", actionFailed: "ทำไม่สำเร็จ ลองอีกครั้งนะ",
    unsavedTitle: "รูปนี้ยังไม่ถูกเก็บ", unsavedBody: "ถ้าไปต่อ รูปที่วาดอยู่จะหายไป บันทึกรูปภาพก่อนได้นะ", unsavedLeave: "ไปต่อโดยไม่เก็บ", unsavedStay: "อยู่ต่อ",
    keepTitle: "เก็บรูปนี้ไว้ไหม?", keepBodyNew: "ถ้าเก็บ รูปจะอยู่ใน “ผลงานของฉัน” ถ้าไม่เก็บ รูปจะหายไป", keepBodyChanged: "ถ้าไม่เก็บ รูปจะกลับไปเป็นแบบก่อนเปิดมาวาดครั้งนี้",
    keepRemember: "จำไว้ ครั้งหน้าเก็บให้เลย", keepKeep: "เก็บไว้", keepDiscard: "ไม่เก็บ", keepStay: "วาดต่อ",
    askToKeep: "ถามก่อนออกจากรูป",
    saved: "เก็บในเครื่องแล้ว", saving: "กำลังเก็บ…", notSaved: "ยังไม่ได้เก็บ", offlineReady: "ใช้แบบไม่มีเน็ตได้แล้ว",
    install: "ติดตั้งแอป", iosTitle: "เพิ่มไว้ที่หน้าจอโฮม", iosSteps: ["กดปุ่มแชร์ในแถบของ Safari", "เลือก “เพิ่มไปยังหน้าจอโฮม”", "กด “เพิ่ม”"],
    updateReady: "มีเวอร์ชันใหม่", updateNow: "อัปเดต", updateBlocked: "ยังอัปเดตไม่ได้ เพราะรูปนี้ยังไม่ถูกเก็บ",
    loading: "กำลังเปิดกระดาษ…", artboard: "กระดาษวาดรูป",
  },
  en: {
    draw: "Draw", color: "Color", trace: "Trace", myArt: "My Art", savePicture: "Save Picture",
    newDrawing: "New paper", undo: "Undo", redo: "Redo", clear: "Clear paper", menu: "Menu", close: "Close", cancel: "Cancel",
    modes: "Choose an activity", tools: "Tools", colors: "Colors", customColor: "Pick any color", brushSize: "Brush size", brushPreset: (n) => `Size ${n}`,
    colorNames: ["Black", "Gray", "Light gray", "White", "Dark brown", "Brown", "Peach", "Red", "Red orange", "Orange", "Golden yellow", "Yellow", "Light green", "Green", "Dark green", "Teal", "Pale blue", "Sky blue", "Blue", "Navy", "Lavender", "Purple", "Light pink", "Pink"],
    tool: { pencil: "Pencil", marker: "Marker", crayon: "Crayon", brush: "Brush", fill: "Fill", eraser: "Eraser", sticker: "Stickers" },
    sticker: { heart: "Heart", star: "Star", circle: "Circle", flower: "Flower", cloud: "Cloud", smiley: "Smiley" },
    category: { animals: "Animals", sea: "Sea", dinosaurs: "Dinosaurs", vehicles: "Vehicles", nature: "Nature", space: "Space", food: "Food", toys: "Toys", people: "People", thailand: "Thailand" },
    adultCategory: { mandala: "Mandalas", stars: "Stars", flowers: "Flowers", wildlife: "Wildlife", ocean: "Ocean", wings: "Wings", scenery: "Scenery", buildings: "Architecture", siam: "Thailand", waterfalls: "Waterfalls" },
    morePictures: "More pictures", adultMode: "Grown-up mode", adultHint: "Detailed AI-generated line art and every shade of color", needsNetwork: "This picture needs the internet the first time it is opened.",
    mixTitle: "Mix a color", hue: "Hue", saturation: "Saturation", lightness: "Brightness", hexCode: "Color code", shades: "Shades", recentColors: "Recent colors", useColor: "Use this color",
    traceCategory: { lines: "Lines", shapes: "Shapes", numbers: "Numbers", thai: "ก ข ค", english: "A B C" },
    orientation: { landscape: "Wide", portrait: "Tall", square: "Square" },
    chooseShape: "Pick your paper", choosePicture: "Pick a picture to color", chooseTrace: "Pick a line to trace",
    clearTitle: "Clear the paper?", clearBody: "Your painting will be wiped away. You can bring it back with Undo.", clearConfirm: "Clear it",
    zoom: "Zoom in", zoomWhole: "Show whole picture", zoomIn: "Bigger", zoomOut: "Smaller", movePaper: "Move the picture",
    fullscreen: "Full screen", exitFullscreen: "Leave full screen", language: "Language",
    rename: "Rename", renameTitle: "Name your picture", nameLabel: "Picture name", ok: "OK", duplicate: "Duplicate", copyName: (n) => `${n} (copy)`,
    remove: "Delete", removeTitle: (n) => `Delete “${n}”?`, removeBody: "You can't get it back afterwards.", removeConfirm: "Delete it",
    emptyGallery: "No pictures yet. Go and draw one!", loadingGallery: "Opening…", galleryFailed: "Can't open the pictures on this device", retry: "Try again", openNow: "Open", current: "Drawing now",
    storageNote: "Pictures are kept on this device only. Clearing browser data or removing the app may delete them. Use “Save Picture” to keep important ones.",
    share: "Share", download: "Download", preparing: "Getting your picture ready…", exportFailed: "The picture file couldn't be made. Please try again.", exportHint: "Keep it as a PNG file",
    saveErrorQuota: "This device is full. This picture isn't stored yet.", saveErrorOther: "This picture can't be stored on this device.", openFailed: "This picture couldn't be opened.", actionFailed: "That didn't work. Please try again.",
    unsavedTitle: "This picture isn't stored", unsavedBody: "If you go on, the picture you are drawing will be lost. You can save it as a file first.", unsavedLeave: "Go on without it", unsavedStay: "Stay here",
    keepTitle: "Keep this picture?", keepBodyNew: "Keep it and it goes to My Art. Otherwise it will be gone.", keepBodyChanged: "If you don't keep it, the picture goes back to how it was before you opened it this time.",
    keepRemember: "Remember: always keep, don't ask again", keepKeep: "Keep it", keepDiscard: "Don't keep", keepStay: "Keep drawing",
    askToKeep: "Ask before leaving a picture",
    saved: "Stored on this device", saving: "Storing…", notSaved: "Not stored yet", offlineReady: "Ready to use offline",
    install: "Install app", iosTitle: "Add to Home Screen", iosSteps: ["Tap the Share button in Safari", "Choose “Add to Home Screen”", "Tap “Add”"],
    updateReady: "New version available", updateNow: "Update", updateBlocked: "Can't update yet, because this picture isn't stored.",
    loading: "Opening your paper…", artboard: "Drawing paper",
  },
};
