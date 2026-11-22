/** Competition rubric: 3 groups × 6 criteria × 10 points = 180 total. */
export const RUBRIC = [
  {
    title: "⭐ ความน่าสนใจและความน่าเล่น",
    criteria: [
      "ความน่าสนใจของตัวละคร",
      "ความน่าติดตามของเรื่องราว",
      "ความน่าสนใจของสถานการณ์",
      "ความสามารถในการสร้าง Interaction",
      "ความรู้สึกว่า “อยากลองเล่นต่อ”",
      "ความแตกต่างของประสบการณ์ระหว่างตัวละครทั้ง 3 ตัว"
    ]
  },
  {
    title: "💡 ความคิดสร้างสรรค์",
    criteria: [
      "การตีความหัวข้อที่ได้รับ",
      "ความแปลกใหม่ของจักรวาล",
      "แนวคิดของตัวละคร",
      "วิธีการเชื่อมโยงตัวละครเข้าด้วยกัน",
      "การนำองค์ประกอบต่าง ๆ มาประยุกต์ใช้",
      "ความสามารถในการนำเสนอสิ่งที่แตกต่างจากผลงานทั่วไป"
    ]
  },
  {
    title: "📚 ความสมบูรณ์ของเนื้อหา",
    criteria: [
      "ความสมเหตุสมผลของจักรวาล/ความสอดคล้องของข้อมูล",
      "Lore และ Worldbuilding",
      "ประวัติและบุคลิกของตัวละคร",
      "ความสัมพันธ์ระหว่างตัวละคร",
      "ความครบถ้วนของเนื้อหาที่จำเป็นต่อการเล่น",
      "ความเชื่อมโยงระหว่างตัวละครกับจักรวาล"
    ]
  }
] as const;

export const MAX_CRITERION_SCORE = 10;
export const MAX_CATEGORY_SCORE = 60;
export const MAX_TOTAL_SCORE = 180;

export type SubScores = number[][];

/** Rejects blanks, decimals, out-of-range values, wrong dimensions, and string numbers. */
export function isValidSubScores(value: unknown): value is SubScores {
  return Array.isArray(value) && value.length === RUBRIC.length &&
    RUBRIC.every((group, i) =>
      Array.isArray(value[i]) && value[i].length === group.criteria.length &&
      value[i].every((n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MAX_CRITERION_SCORE)
    );
}

export function calculateCategoryTotals(scores: SubScores): [number, number, number] {
  if (!isValidSubScores(scores)) throw new Error("INVALID_SUB_SCORES");
  return scores.map(group => group.reduce((sum, value) => sum + value, 0)) as [number, number, number];
}

/** Unsubmitted draft input may contain blanks; only valid integers 0–10 otherwise. */
export function isValidDraftSubScores(value: unknown): value is string[][] {
  return Array.isArray(value) && value.length === RUBRIC.length &&
    RUBRIC.every((group, i) => Array.isArray(value[i]) &&
      value[i].length === group.criteria.length &&
      value[i].every((entry: unknown) =>
        typeof entry === "string" && (entry === "" || /^(?:[0-9]|10)$/.test(entry))));
}

/** 5 judges each award at most 180 points. */
export const JUDGE_COUNT = 5;
export const MAX_PANEL_TOTAL = MAX_TOTAL_SCORE * JUDGE_COUNT;
export const MAX_PANEL_CATEGORY_SCORE = MAX_CATEGORY_SCORE * JUDGE_COUNT;
