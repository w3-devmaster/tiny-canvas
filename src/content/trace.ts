import { guide } from "./trace-guide";
import type { TraceExercise } from "./types";

export const BASIC_TRACES: readonly TraceExercise[] = [
  {
    id: "trace-horizontal",
    category: "lines",
    name: { th: "เส้นนอน", en: "Straight lines" },
    svg: guide("M220 270H1380M220 490H1380M220 710H1380M220 930H1380", [
      [220, 270, 0],
      [220, 490, 0],
      [220, 710, 0],
      [220, 930, 0],
    ]),
  },
  {
    id: "trace-vertical",
    category: "lines",
    name: { th: "เส้นตั้งและเส้นเฉียง", en: "Down and slanted lines" },
    svg: guide("M220 220V980M430 220V980M640 220V980M1060 220L800 980M1270 220L1010 980M1480 220L1220 980", [
      [220, 220, 90],
      [430, 220, 90],
      [640, 220, 90],
      [1060, 220, 109],
      [1270, 220, 109],
      [1480, 220, 109],
    ]),
  },
  {
    id: "trace-waves",
    category: "lines",
    name: { th: "เส้นคลื่น", en: "Waves" },
    svg: guide(
      [300, 600, 900]
        .map((y) => `M200 ${y}C300 ${y - 200} 400 ${y - 200} 500 ${y}S700 ${y + 200} 800 ${y}S1000 ${y - 200} 1100 ${y}S1300 ${y + 200} 1400 ${y}`)
        .join(""),
      [
        [200, 300, -60],
        [200, 600, -60],
        [200, 900, -60],
      ],
    ),
  },
  {
    id: "trace-zigzag",
    category: "lines",
    name: { th: "เส้นซิกแซก", en: "Zigzag" },
    svg: guide("M200 500L400 220L600 500L800 220L1000 500L1200 220L1400 500M200 980L400 700L600 980L800 700L1000 980L1200 700L1400 980", [
      [200, 500, -54],
      [200, 980, -54],
    ]),
  },
  {
    id: "trace-circle",
    category: "shapes",
    name: { th: "วงกลม", en: "Circle" },
    svg: guide("M800 180A420 420 0 1 0 800 1020A420 420 0 1 0 800 180", [[800, 180, 176]]),
  },
  {
    id: "trace-square",
    category: "shapes",
    name: { th: "สี่เหลี่ยม", en: "Square" },
    svg: guide("M420 220H1180V980H420Z", [[420, 220, 0]]),
  },
  {
    id: "trace-triangle",
    category: "shapes",
    name: { th: "สามเหลี่ยม", en: "Triangle" },
    svg: guide("M800 200L1280 980H320Z", [[800, 200, 58]]),
  },
  {
    id: "trace-heart",
    category: "shapes",
    name: { th: "หัวใจ", en: "Heart" },
    svg: guide("M800 390C710 130 300 140 300 480C300 740 620 880 800 1040C980 880 1300 740 1300 480C1300 140 890 130 800 390", [
      [800, 390, -118],
    ]),
  },
  {
    id: "trace-spiral",
    category: "lines",
    name: { th: "ก้นหอย", en: "Spiral" },
    svg: guide("M725 580A75 75 0 0 1 875 580A150 150 0 0 1 575 580A225 225 0 0 1 1025 580A300 300 0 0 1 425 580A375 375 0 0 1 1175 580A450 450 0 0 1 725 1030", [
      [725, 580, -80],
    ]),
  },
  {
    id: "trace-number-1",
    category: "numbers",
    name: { th: "เลข 1", en: "Number 1" },
    svg: guide("M590 400L830 190V1010", [[590, 400, -41]]),
  },
  {
    id: "trace-number-2",
    category: "numbers",
    name: { th: "เลข 2", en: "Number 2" },
    svg: guide("M540 430C550 100 1060 100 1060 430C1060 640 760 780 540 1010H1090", [[540, 430, -80]]),
  },
  {
    id: "trace-number-3",
    category: "numbers",
    name: { th: "เลข 3", en: "Number 3" },
    svg: guide("M560 320C640 120 1040 130 1030 380C1025 520 900 575 780 580C930 580 1070 650 1070 800C1070 1070 640 1090 540 880", [
      [560, 320, -58],
    ]),
  },
];
