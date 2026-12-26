# Asset manifest

All artwork in TinyCanvas was originally authored for this project as SVG markup or drawing code. It contains no third-party art, traced images or existing characters. Third-party interface icons and the text font are listed at the end.

## Colouring templates

Origin: original SVG line art, authored for this project.

### Animals (`src/content/animals.ts`)

| ID | English | Thai |
| --- | --- | --- |
| `animals-cat` | Kitty Cat | แมวเหมียว |
| `animals-elephant` | Little Elephant | ช้างน้อย |
| `animals-fish` | Little Fish | ปลาน้อย |
| `animals-rabbit` | Bunny and Carrot | กระต่ายกับแครอท |

### Dinosaurs (`src/content/dinosaurs.ts`)

| ID | English | Thai |
| --- | --- | --- |
| `dinosaurs-long-neck` | Long-Neck Dinosaur | ไดโนเสาร์คอยาว |
| `dinosaurs-t-rex` | T-Rex | ทีเร็กซ์ |
| `dinosaurs-triceratops` | Triceratops | ไทรเซราทอปส์ |
| `dinosaurs-stegosaurus` | Stegosaurus | สเตโกซอรัส |

### Vehicles (`src/content/vehicles.ts`)

| ID | English | Thai |
| --- | --- | --- |
| `vehicles-car` | Little Car | รถยนต์คันจิ๋ว |
| `vehicles-train` | Choo-Choo Train | รถไฟปู๊นปู๊น |
| `vehicles-boat` | Sailboat | เรือใบ |
| `vehicles-tuk-tuk` | Tuk-Tuk | ตุ๊กตุ๊ก |

### Nature (`src/content/nature.ts`)

| ID | English | Thai |
| --- | --- | --- |
| `nature-flower` | Happy flower | ดอกไม้ยิ้ม |
| `nature-house` | House and apple tree | บ้านกับต้นแอปเปิล |
| `nature-butterfly` | Butterfly | ผีเสื้อ |
| `nature-mushroom` | Mushrooms and snail | เห็ดกับหอยทาก |

### Space (`src/content/space.ts`)

| ID | English | Thai |
| --- | --- | --- |
| `space-rocket` | Rocket | จรวด |
| `space-planet` | Ringed planet | ดาวเคราะห์มีวงแหวน |
| `space-astronaut` | Astronaut | นักบินอวกาศ |
| `space-ufo` | Friendly UFO | ยานอวกาศใจดี |

## Trace exercises

Origin: original SVG paths, authored for this project. Numbers are drawn as paths, not taken from a font.

### Exercises (`src/content/trace.ts`)

| ID | English | Thai |
| --- | --- | --- |
| `trace-horizontal` | Straight lines | เส้นนอน |
| `trace-vertical` | Down and slanted lines | เส้นตั้งและเส้นเฉียง |
| `trace-waves` | Waves | เส้นคลื่น |
| `trace-zigzag` | Zigzag | เส้นซิกแซก |
| `trace-circle` | Circle | วงกลม |
| `trace-square` | Square | สี่เหลี่ยม |
| `trace-triangle` | Triangle | สามเหลี่ยม |
| `trace-heart` | Heart | หัวใจ |
| `trace-spiral` | Spiral | ก้นหอย |
| `trace-number-1` | Number 1 | เลข 1 |
| `trace-number-2` | Number 2 | เลข 2 |
| `trace-number-3` | Number 3 | เลข 3 |

## Stickers

Origin: original shapes drawn in code by the drawing engine (`src/engine`).

| ID |
| --- |
| `heart` |
| `star` |
| `circle` |
| `flower` |
| `cloud` |
| `smiley` |

## App icons

Origin: original SVG drawing of a smiling crayon in `scripts/generate-icons.mjs`, which generates these files.

| File |
| --- |
| `public/favicon.ico` |
| `public/icons/favicon.png` |
| `public/icons/icon-192.png` |
| `public/icons/icon-512.png` |
| `public/icons/maskable-512.png` |
| `public/icons/apple-touch-icon.png` |

## Third-party interface icons

| Package | Use | Licence |
| --- | --- | --- |
| [lucide-react](https://lucide.dev) | Toolbar and interface icons | ISC |

## Fonts

Interface text uses Mali (Cadson Demak), SIL Open Font License 1.1, bundled from `@fontsource/mali`.

The layered sources of the colouring pages are in `scripts/art`; `pnpm art` regenerates `src/content/{animals,dinosaurs,vehicles,nature,space}.ts`.
