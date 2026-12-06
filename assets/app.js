const TOPICS = [
  "Swift",
  "Objective-C",
  "UIKit",
  "Architecture",
  "Networking",
  "Security",
  "Concurrency",
  "Mobile",
  "CodeReading",
  "IQ"
];

const MOCK_RATIOS = {
  Swift: 6,
  "Objective-C": 3,
  UIKit: 5,
  Architecture: 4,
  Networking: 5,
  Security: 4,
  Concurrency: 4,
  Mobile: 3,
  CodeReading: 12,
  IQ: 4
};

const TAMS_BATCHES = [
  {
    key: "batch1",
    file: "batch1_swift_objc.json",
    title: "Batch 1: Swift & Objective-C",
    idLabel: "sw-*, objc-*",
    prefixes: ["sw-", "objc-"],
    topics: ["Swift", "Objective-C"],
    target: 40
  },
  {
    key: "batch2",
    file: "batch2_uikit_arch.json",
    title: "Batch 2: UIKit & Architecture",
    idLabel: "uikit-*, arch-*",
    prefixes: ["uikit-", "arch-"],
    topics: ["UIKit", "Architecture"],
    target: 40
  },
  {
    key: "batch3",
    file: "batch3_net_sec.json",
    title: "Batch 3: Networking & Security",
    idLabel: "net-*, sec-*",
    prefixes: ["net-", "sec-"],
    topics: ["Networking", "Security"],
    target: 40
  },
  {
    key: "batch4",
    file: "batch4_conc_mob.json",
    title: "Batch 4: Concurrency & Mobile",
    idLabel: "conc-*, mob-*",
    prefixes: ["conc-", "mob-"],
    topics: ["Concurrency", "Mobile"],
    target: 35
  },
  {
    key: "batch5",
    file: "batch5_code_reading.json",
    title: "Batch 5: Code Reading",
    idLabel: "code-*",
    prefixes: ["code-"],
    topics: ["CodeReading"],
    target: 45
  },
  {
    key: "batch6",
    file: "batch6_iq.json",
    title: "Batch 6: IQ & Logic",
    idLabel: "iq-*",
    prefixes: ["iq-"],
    topics: ["IQ"],
    target: 20
  }
];

const STORAGE_KEYS = {
  TAMS_QUESTIONS: "vnpt_tams_questions_v3",
  TAMS_MISTAKES: "vnpt_tams_mistakes_v3",
  TAMS_SEEN: "vnpt_tams_seen_v3",
  TAMS_IN_PROGRESS: "vnpt_tams_in_progress_v3",
  TAMS_SETTINGS: "vnpt_tams_settings_v3",
  INT_SCENARIOS: "vnpt_int_scenarios_v3",
  INT_QUIZ: "vnpt_int_quiz_v3",
  INT_MISTAKES: "vnpt_int_mistakes_v3",
  THEME: "vnpt_theme_v3",
  GIST_CONFIG: "vnpt_gist_config_v3",
  DATA_BOOTSTRAPPED: "vnpt_data_bootstrapped_v4"
};

const PACING_TARGET_SEC = 72;
const SUSTAINED_SLOW_THRESHOLD = 4;
const RING_RADIUS = 70;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const PROGRESS_GIST_FILENAME = "vnpt_workbench_progress.json";

const defaultSettings = {
  questionCount: 50,
  shuffleMode: "stratified", // "random" | "stratified" | "unseen_wrong"
  shuffleOptions: true
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatClock(sec) {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function sanitizeExplanation(text) {
  if (!text || typeof text !== "string") return "";
  return text
    .replace(/\b(option|choice|answer)\s+[A-D]\b/gi, "this choice")
    .replace(/\bđáp án\s+[A-D]\b/gi, "lựa chọn này")
    .trim();
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function prepareQuestionWithShuffledOptions(q, shouldShuffleOptions = true) {
  if (!shouldShuffleOptions) {
    return {
      ...q,
      options: [...q.options],
      explanationEn: sanitizeExplanation(q.explanationEn || "")
    };
  }
  const indexed = q.options.map((text, idx) => ({
    text,
    isCorrect: idx === q.answer
  }));
  const shuffled = shuffleArray(indexed);
  const newAnswerIndex = shuffled.findIndex((item) => item.isCorrect);
  return {
    ...q,
    options: shuffled.map((item) => item.text),
    answer: newAnswerIndex >= 0 ? newAnswerIndex : 0,
    explanationEn: sanitizeExplanation(q.explanationEn || "")
  };
}

const state = {
  dark: loadJson(STORAGE_KEYS.THEME, false),
  screen: "home", // "home" | "mock" | "drill" | "weakness" | "interview" | "sync"
  tamsQuestions: loadJson(STORAGE_KEYS.TAMS_QUESTIONS, []),
  tamsMistakes: loadJson(STORAGE_KEYS.TAMS_MISTAKES, {}),
  tamsSeenIds: loadJson(STORAGE_KEYS.TAMS_SEEN, []),
  tamsSettings: { ...defaultSettings, ...loadJson(STORAGE_KEYS.TAMS_SETTINGS, defaultSettings) },
  inProgressMock: loadJson(STORAGE_KEYS.TAMS_IN_PROGRESS, null),
  mockSubmitted: false,
  mockAnswers: {},
  mockCurrentIdx: 0,
  mockRemainingSec: 3600,
  mockElapsedSec: 0,
  mockSlowStreak: 0,
  mockShowSubmitConfirm: false,
  mockShowCancelConfirm: false,
  lastSubmittedQuestions: [],
  lastSubmittedAnswers: {},
  // Topic drill
  drillTopic: "Swift",
  drillQueue: [],
  drillIndex: 0,
  drillSelectedOption: null,
  drillShowKeywordsVi: false,
  drillLimitOverride: null,
  // Interview Prep
  intSubTab: "scenarios", // "scenarios" | "quiz" | "speaking"
  intScenarios: loadJson(STORAGE_KEYS.INT_SCENARIOS, []),
  intQuiz: loadJson(STORAGE_KEYS.INT_QUIZ, []),
  intMistakes: loadJson(STORAGE_KEYS.INT_MISTAKES, {}),
  scenarioCategory: "Tất cả",
  scenarioIndex: 0,
  scenarioLayers: {
    framework: false,
    keywords: false,
    followUp: false,
    weaknessDefense: false
  },
  // Interview Quiz
  intQuizGroup: "Tất cả",
  intQuizQueue: [],
  intQuizIndex: 0,
  intQuizSelected: null,
  // Speaking Room
  speakingScenarioIdx: 0,
  speakingRemainingSec: 90,
  speakingRunning: false,
  speakingRevealAnswer: false,
  // Data & Progress Sync
  repoSyncLoading: false,
  repoSyncFeedback: null,
  tamsBatchFeedback: null,
  intBatchFeedback: null,
  progressFileFeedback: null,
  gistConfig: { token: "", gistId: "", ...loadJson(STORAGE_KEYS.GIST_CONFIG, {}) },
  gistShowToken: false,
  gistLoading: false,
  gistFeedback: null
};

if (state.inProgressMock && Array.isArray(state.inProgressMock.questions) && state.inProgressMock.questions.length > 0) {
  state.mockAnswers = state.inProgressMock.answers || {};
  state.mockCurrentIdx = Math.min(state.inProgressMock.currentIdx || 0, state.inProgressMock.questions.length - 1);
  state.mockRemainingSec = typeof state.inProgressMock.remainingSec === "number" ? state.inProgressMock.remainingSec : 3600;
  state.mockElapsedSec = typeof state.inProgressMock.elapsedSec === "number" ? state.inProgressMock.elapsedSec : 0;
  state.mockSlowStreak = typeof state.inProgressMock.slowStreak === "number" ? state.inProgressMock.slowStreak : 0;
}

function saveSettings() {
  saveJson(STORAGE_KEYS.TAMS_SETTINGS, state.tamsSettings);
}

function markTamsSeen(ids) {
  const set = new Set(state.tamsSeenIds);
  ids.forEach((id) => set.add(id));
  state.tamsSeenIds = Array.from(set);
  saveJson(STORAGE_KEYS.TAMS_SEEN, state.tamsSeenIds);
}

function selectQuestionsBySettings(pool, desiredCount, isMockContext = true) {
  if (!Array.isArray(pool) || pool.length === 0) return [];
  const count = Math.min(Math.max(1, desiredCount), pool.length);
  const mode = state.tamsSettings.shuffleMode;
  let chosen = [];

  if (mode === "random") {
    chosen = shuffleArray(pool).slice(0, count);
  } else if (mode === "unseen_wrong") {
    const seenSet = new Set(state.tamsSeenIds);
    const unresolvedWrong = pool.filter((q) => state.tamsMistakes[q.id] && !state.tamsMistakes[q.id].resolved);
    const wrongIds = new Set(unresolvedWrong.map((w) => w.id));
    const unseen = pool.filter((q) => !seenSet.has(q.id) && !wrongIds.has(q.id));
    const unseenIds = new Set(unseen.map((u) => u.id));
    const rest = pool.filter((q) => !wrongIds.has(q.id) && !unseenIds.has(q.id));
    const ordered = [
      ...shuffleArray(unseen),
      ...shuffleArray(unresolvedWrong),
      ...shuffleArray(rest)
    ];
    chosen = shuffleArray(ordered.slice(0, count));
  } else {
    if (!isMockContext) {
      chosen = shuffleArray(pool).slice(0, count);
    } else {
      const selectedIds = new Set();
      const scale = count / 50;
      const byTopic = {};
      for (const t of TOPICS) {
        byTopic[t] = shuffleArray(pool.filter((q) => q.topic === t));
      }
      for (const t of TOPICS) {
        const rawQuota = (MOCK_RATIOS[t] || 0) * scale;
        const quota = Math.max(0, Math.round(rawQuota));
        const bucket = byTopic[t] || [];
        let taken = 0;
        for (const item of bucket) {
          if (taken >= quota || chosen.length >= count) break;
          if (!selectedIds.has(item.id)) {
            selectedIds.add(item.id);
            chosen.push(item);
            taken++;
          }
        }
      }
      if (chosen.length < count) {
        const leftovers = shuffleArray(pool.filter((q) => !selectedIds.has(q.id)));
        for (const item of leftovers) {
          if (chosen.length >= count) break;
          selectedIds.add(item.id);
          chosen.push(item);
        }
      }
      chosen = shuffleArray(chosen);
    }
  }

  return chosen.map((q) => prepareQuestionWithShuffledOptions(q, state.tamsSettings.shuffleOptions));
}

function persistInProgressMock() {
  if (!state.inProgressMock || state.mockSubmitted) {
    state.inProgressMock = null;
    localStorage.removeItem(STORAGE_KEYS.TAMS_IN_PROGRESS);
    return;
  }
  const payload = {
    questions: state.inProgressMock.questions,
    answers: state.mockAnswers,
    currentIdx: state.mockCurrentIdx,
    remainingSec: state.mockRemainingSec,
    elapsedSec: state.mockElapsedSec,
    slowStreak: state.mockSlowStreak
  };
  state.inProgressMock = payload;
  saveJson(STORAGE_KEYS.TAMS_IN_PROGRESS, payload);
}

function startNewMockExam() {
  if (!state.tamsQuestions.length) {
    state.mockSubmitted = false;
    state.screen = "mock";
    render();
    return;
  }
  const selected = selectQuestionsBySettings(state.tamsQuestions, state.tamsSettings.questionCount, true);
  const totalSeconds = selected.length * PACING_TARGET_SEC;
  markTamsSeen(selected.map((q) => q.id));
  state.mockSubmitted = false;
  state.mockAnswers = {};
  state.mockCurrentIdx = 0;
  state.mockRemainingSec = totalSeconds;
  state.mockElapsedSec = 0;
  state.mockSlowStreak = 0;
  state.mockShowSubmitConfirm = false;
  state.mockShowCancelConfirm = false;
  state.inProgressMock = {
    questions: selected,
    answers: {},
    currentIdx: 0,
    remainingSec: totalSeconds,
    elapsedSec: 0,
    slowStreak: 0
  };
  persistInProgressMock();
  state.screen = "mock";
  render();
}

function abandonMockExam() {
  state.inProgressMock = null;
  localStorage.removeItem(STORAGE_KEYS.TAMS_IN_PROGRESS);
  state.mockAnswers = {};
  state.mockCurrentIdx = 0;
  state.mockRemainingSec = 3600;
  state.mockElapsedSec = 0;
  state.mockSlowStreak = 0;
  state.mockSubmitted = false;
  state.mockShowSubmitConfirm = false;
  state.mockShowCancelConfirm = false;
  state.screen = "home";
  render();
}

function recordTamsWrong(q) {
  const prev = state.tamsMistakes[q.id];
  state.tamsMistakes[q.id] = {
    id: q.id,
    topic: q.topic,
    level: q.level || "mid",
    wrongCount: (prev ? prev.wrongCount : 0) + 1,
    lastWrongAt: new Date().toISOString(),
    resolved: false
  };
  saveJson(STORAGE_KEYS.TAMS_MISTAKES, state.tamsMistakes);
}

function recordTamsCorrectInDrill(q) {
  if (state.tamsMistakes[q.id]) {
    state.tamsMistakes[q.id] = {
      ...state.tamsMistakes[q.id],
      resolved: true,
      resolvedAt: new Date().toISOString()
    };
    saveJson(STORAGE_KEYS.TAMS_MISTAKES, state.tamsMistakes);
  }
}

function submitMockExam() {
  if (!state.inProgressMock) return;
  const qs = state.inProgressMock.questions;
  for (const q of qs) {
    const picked = state.mockAnswers[q.id];
    if (picked !== undefined && picked !== q.answer) {
      recordTamsWrong(q);
    }
  }
  state.lastSubmittedQuestions = [...qs];
  state.lastSubmittedAnswers = { ...state.mockAnswers };
  state.mockSubmitted = true;
  state.mockShowSubmitConfirm = false;
  state.mockShowCancelConfirm = false;
  state.inProgressMock = null;
  localStorage.removeItem(STORAGE_KEYS.TAMS_IN_PROGRESS);
  render();
}

function startDrill(topic, customLimit = null) {
  state.drillTopic = topic;
  state.drillLimitOverride = customLimit;
  const pool = state.tamsQuestions.filter((q) => q.topic === topic);
  const count = customLimit ? customLimit : state.tamsSettings.questionCount;
  state.drillQueue = selectQuestionsBySettings(pool, count, false);
  if (state.drillQueue.length) {
    markTamsSeen(state.drillQueue.map((q) => q.id));
  }
  state.drillIndex = 0;
  state.drillSelectedOption = null;
  state.drillShowKeywordsVi = false;
  state.screen = "drill";
  render();
}

function computeTamsWeaknessStats() {
  const mistakes = Object.values(state.tamsMistakes);
  return TOPICS.map((topic) => {
    const bankCount = state.tamsQuestions.filter((q) => q.topic === topic).length;
    const topicMistakes = mistakes.filter((m) => m.topic === topic);
    const activeCount = topicMistakes.filter((m) => !m.resolved).length;
    const wrongHits = topicMistakes.reduce((sum, m) => sum + (m.wrongCount || 1), 0);
    const denom = Math.max(bankCount, wrongHits, 1);
    const errorRate = Math.min(100, Math.round((wrongHits / denom) * 100));
    let badge = null;
    if (errorRate > 35) badge = { label: "Cần ôn gấp", tone: "danger" };
    else if (errorRate >= 20) badge = { label: "Cần củng cố", tone: "warn" };
    return { topic, bankCount, activeCount, errorRate, badge };
  }).sort((a, b) => b.errorRate - a.errorRate || b.activeCount - a.activeCount);
}

// ==========================================
// Batch Validators & Smart Import / Delete
// ==========================================
function validateTamsSchema(item) {
  if (!item || typeof item !== "object") return "Phần tử không phải object";
  if (typeof item.question !== "string" || !item.question.trim()) return "Thiếu nội dung question";
  if (!Array.isArray(item.options) || item.options.length !== 4 || item.options.some((o) => typeof o !== "string" || !o.trim())) {
    return "options phải là mảng đúng 4 chuỗi không rỗng";
  }
  if (typeof item.answer !== "number" || !Number.isInteger(item.answer) || item.answer < 0 || item.answer > 3) {
    return "answer phải là số nguyên từ 0 đến 3";
  }
  if (!TOPICS.includes(item.topic)) return `topic "${item.topic}" không nằm trong danh sách chuẩn`;
  return null;
}

function normalizeTamsItem(item, idx, batchKey = null) {
  return {
    id: item.id ? String(item.id) : `${batchKey || "tams"}-${Date.now()}-${idx}`,
    topic: item.topic,
    level: ["basic", "mid", "trap"].includes(item.level) ? item.level : "mid",
    question: item.question.trim(),
    code: typeof item.code === "string" && item.code.trim() ? item.code : null,
    options: item.options.map((o) => o.trim()),
    answer: item.answer,
    explanationEn: sanitizeExplanation(item.explanationEn || ""),
    keywordsVi: typeof item.keywordsVi === "string" ? item.keywordsVi.trim() : "",
    ...(batchKey ? { _batchKey: batchKey } : {})
  };
}

function questionBelongsToBatch(q, batchDef) {
  if (q._batchKey && q._batchKey === batchDef.key) return true;
  const idLower = String(q.id || "").toLowerCase();
  if (batchDef.prefixes.some((p) => idLower.startsWith(p))) return true;
  if (!q._batchKey && batchDef.topics.includes(q.topic) && !TAMS_BATCHES.some((b) => b.key !== batchDef.key && b.prefixes.some((p) => idLower.startsWith(p)))) {
    return true;
  }
  return false;
}

function getBatchQuestions(batchDef) {
  return state.tamsQuestions.filter((q) => questionBelongsToBatch(q, batchDef));
}

function importTamsBatch(batchDef, rawList) {
  const valid = [];
  const errors = [];
  rawList.forEach((item, idx) => {
    const err = validateTamsSchema(item);
    if (err) {
      errors.push(`Mục #${idx + 1}: ${err}`);
    } else {
      valid.push(normalizeTamsItem(item, idx, batchDef.key));
    }
  });

  if (valid.length === 0) {
    return {
      ok: false,
      count: 0,
      message: `${batchDef.title}: Không có câu nào đạt chuẩn schema (${errors[0] || "Lỗi dữ liệu"}).`
    };
  }

  // Filter by batch prefixes if any item matches; otherwise use all valid items in file
  const prefixMatched = valid.filter((q) => {
    const idLower = String(q.id || "").toLowerCase();
    return batchDef.prefixes.some((p) => idLower.startsWith(p));
  });
  const chosenForBatch = prefixMatched.length > 0 ? prefixMatched : valid;

  // Deduplicate within this batch by id
  const seenIds = new Set();
  const dedupedBatch = [];
  for (const q of chosenForBatch) {
    if (!seenIds.has(q.id)) {
      seenIds.add(q.id);
      dedupedBatch.push(q);
    }
  }

  // Keep other batches untouched, replace only this batch's slot
  const remaining = state.tamsQuestions.filter((q) => !questionBelongsToBatch(q, batchDef));
  state.tamsQuestions = [...remaining, ...dedupedBatch];
  saveJson(STORAGE_KEYS.TAMS_QUESTIONS, state.tamsQuestions);

  return {
    ok: true,
    count: dedupedBatch.length,
    message: `Đã nạp ${dedupedBatch.length} câu cho ${batchDef.title}${errors.length ? ` (bỏ qua ${errors.length} lỗi)` : ""}.`
  };
}

function deleteTamsBatch(batchDef) {
  state.tamsQuestions = state.tamsQuestions.filter((q) => !questionBelongsToBatch(q, batchDef));
  saveJson(STORAGE_KEYS.TAMS_QUESTIONS, state.tamsQuestions);
  state.tamsBatchFeedback = { ok: true, message: `Đã xóa toàn bộ câu hỏi của ${batchDef.title}.` };
  render();
}

function validateScenarioSchema(item) {
  if (!item || typeof item !== "object") return "Phần tử không phải object";
  if (typeof item.question !== "string" || !item.question.trim()) return "Thiếu question";
  if (!item.framework || typeof item.framework !== "object") return "Thiếu object framework";
  return null;
}

function normalizeScenarioItem(item, idx) {
  return {
    id: item.id ? String(item.id) : `sc-${Date.now()}-${idx}`,
    category: typeof item.category === "string" && item.category.trim() ? item.category.trim() : "Tình huống chung",
    question: item.question.trim(),
    cues: Array.isArray(item.cues) ? item.cues.map(String) : [],
    framework: {
      overview: String(item.framework.overview || ""),
      detail: String(item.framework.detail || ""),
      challenge: String(item.framework.challenge || ""),
      solution: String(item.framework.solution || "")
    },
    keywords: Array.isArray(item.keywords) ? item.keywords.map(String) : [],
    followUpTrap: String(item.followUpTrap || ""),
    honestWeaknessDefense: String(item.honestWeaknessDefense || "")
  };
}

function importScenariosBatch(list) {
  const valid = [];
  const errors = [];
  list.forEach((item, idx) => {
    const err = validateScenarioSchema(item);
    if (err) errors.push(`Thẻ #${idx + 1}: ${err}`);
    else valid.push(normalizeScenarioItem(item, idx));
  });
  if (valid.length === 0 && list.length > 0) {
    return { ok: false, count: 0, message: `Scenario Cards: Không có thẻ hợp lệ (${errors[0] || "Lỗi schema"}).` };
  }
  const seen = new Set();
  state.intScenarios = valid.filter((x) => !seen.has(x.id) && seen.add(x.id));
  saveJson(STORAGE_KEYS.INT_SCENARIOS, state.intScenarios);
  state.scenarioIndex = 0;
  return {
    ok: true,
    count: state.intScenarios.length,
    message: `Đã nạp ${state.intScenarios.length} Scenario Cards${errors.length ? ` (${errors.length} lỗi bỏ qua)` : ""}.`
  };
}

function validateIntQuizSchema(item) {
  if (!item || typeof item !== "object") return "Phần tử không phải object";
  if (typeof item.question !== "string" || !item.question.trim()) return "Thiếu question";
  if (!Array.isArray(item.options) || item.options.length !== 4 || item.options.some((o) => typeof o !== "string" || !o.trim())) {
    return "options phải có đúng 4 chuỗi không rỗng";
  }
  if (typeof item.answer !== "number" || !Number.isInteger(item.answer) || item.answer < 0 || item.answer > 3) {
    return "answer phải là số nguyên 0..3";
  }
  return null;
}

function normalizeIntQuizItem(item, idx) {
  return {
    id: item.id ? String(item.id) : `iqz-${Date.now()}-${idx}`,
    group: typeof item.group === "string" && item.group.trim() ? item.group.trim() : "Tình huống thực tế",
    question: item.question.trim(),
    options: item.options.map((o) => String(o).trim()),
    answer: item.answer,
    explanation: String(item.explanation || ""),
    speakingFramework: String(item.speakingFramework || ""),
    keywords: Array.isArray(item.keywords) ? item.keywords.map(String) : []
  };
}

function importIntQuizBatch(list) {
  const valid = [];
  const errors = [];
  list.forEach((item, idx) => {
    const err = validateIntQuizSchema(item);
    if (err) errors.push(`Câu #${idx + 1}: ${err}`);
    else valid.push(normalizeIntQuizItem(item, idx));
  });
  if (valid.length === 0 && list.length > 0) {
    return { ok: false, count: 0, message: `Quiz Interview: Không có câu hợp lệ (${errors[0] || "Lỗi schema"}).` };
  }
  const seen = new Set();
  state.intQuiz = valid.filter((x) => !seen.has(x.id) && seen.add(x.id));
  saveJson(STORAGE_KEYS.INT_QUIZ, state.intQuiz);
  state.intQuizQueue = [];
  state.intQuizIndex = 0;
  return {
    ok: true,
    count: state.intQuiz.length,
    message: `Đã nạp ${state.intQuiz.length} câu Quiz Phản Xạ${errors.length ? ` (${errors.length} lỗi bỏ qua)` : ""}.`
  };
}

function downloadJsonFile(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ==========================================
// Tier 1: Auto-fetch Batch & Interview files from ./data/
// ==========================================
async function safeFetchJson(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function syncFromRepoData(isManual = false) {
  if (isManual) {
    state.repoSyncLoading = true;
    state.repoSyncFeedback = null;
    render();
  }
  const ts = Date.now();
  try {
    const batchResults = await Promise.all(
      TAMS_BATCHES.map(async (b) => {
        const data = await safeFetchJson(`./data/${b.file}?t=${ts}`);
        const list = Array.isArray(data) ? data : Array.isArray(data?.questions) ? data.questions : null;
        if (list && list.length > 0) {
          return importTamsBatch(b, list).count;
        }
        return 0;
      })
    );

    const [scData, quizData] = await Promise.all([
      safeFetchJson(`./data/interview_scenarios.json?t=${ts}`),
      safeFetchJson(`./data/interview_quiz.json?t=${ts}`)
    ]);

    let scCount = 0;
    let quizCount = 0;
    if (Array.isArray(scData) && scData.length > 0) {
      scCount = importScenariosBatch(scData).count;
    }
    if (Array.isArray(quizData) && quizData.length > 0) {
      quizCount = importIntQuizBatch(quizData).count;
    }

    localStorage.setItem(STORAGE_KEYS.DATA_BOOTSTRAPPED, "1");
    if (isManual) {
      const totalLoaded = batchResults.reduce((a, b) => a + b, 0);
      state.repoSyncFeedback = {
        ok: true,
        message: totalLoaded > 0 || scCount > 0 || quizCount > 0
          ? `Đã tải từ Repo: ${totalLoaded} câu TAMS, ${scCount} Scenario Cards, ${quizCount} Quiz Phản Xạ.`
          : "Không tìm thấy file Batch có dữ liệu trong ./data/. Bạn có thể nạp thủ công từng file bên dưới."
      };
    }
  } finally {
    state.repoSyncLoading = false;
    render();
  }
}

// ==========================================
// Khối 3: Progress-Only Sync (Cloud Gist & Offline File)
// ==========================================
function buildProgressPayload() {
  return {
    version: 4,
    updatedAt: new Date().toISOString(),
    tamsMistakes: state.tamsMistakes,
    tamsSeenIds: state.tamsSeenIds,
    intMistakes: state.intMistakes,
    tamsSettings: state.tamsSettings
  };
}

function applyProgressPayload(payload) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, message: "File tiến độ không đúng định dạng JSON." };
  }
  if (payload.tamsMistakes && typeof payload.tamsMistakes === "object") {
    state.tamsMistakes = payload.tamsMistakes;
    saveJson(STORAGE_KEYS.TAMS_MISTAKES, state.tamsMistakes);
  }
  if (Array.isArray(payload.tamsSeenIds)) {
    state.tamsSeenIds = payload.tamsSeenIds;
    saveJson(STORAGE_KEYS.TAMS_SEEN, state.tamsSeenIds);
  }
  if (payload.intMistakes && typeof payload.intMistakes === "object") {
    state.intMistakes = payload.intMistakes;
    saveJson(STORAGE_KEYS.INT_MISTAKES, state.intMistakes);
  }
  if (payload.tamsSettings && typeof payload.tamsSettings === "object") {
    state.tamsSettings = { ...defaultSettings, ...payload.tamsSettings };
    saveSettings();
  }

  const wrongCount = Object.values(state.tamsMistakes).filter((m) => !m.resolved).length;
  const seenCount = state.tamsSeenIds.length;
  return {
    ok: true,
    message: `${wrongCount} câu sai, ${seenCount} câu đã làm`
  };
}

function saveGistConfig() {
  saveJson(STORAGE_KEYS.GIST_CONFIG, state.gistConfig);
}

function formatGistError(status, rawMessage) {
  const msg = String(rawMessage || "");
  if (status === 403 || /resource not accessible/i.test(msg)) {
    return "Token chưa có quyền Gist (403). Hãy tạo Token (classic) và tick quyền 'gist', hoặc nếu dùng Fine-grained token thì bật Account permissions → Gists → Read and write.";
  }
  if (status === 401) {
    return "Token không hợp lệ hoặc đã hết hạn (401). Hãy kiểm tra lại GitHub Token.";
  }
  return msg || `HTTP ${status}`;
}

async function pushProgressToGist() {
  const token = (state.gistConfig.token || "").trim();
  const gistId = (state.gistConfig.gistId || "").trim();
  if (!token) {
    state.gistFeedback = { ok: false, message: "Vui lòng nhập GitHub Token (quyền gist)." };
    render();
    return;
  }
  state.gistLoading = true;
  state.gistFeedback = null;
  render();

  const content = JSON.stringify(buildProgressPayload(), null, 2);
  const body = {
    description: "VNPT iOS Workbench Progress Sync",
    files: {
      [PROGRESS_GIST_FILENAME]: { content }
    }
  };

  try {
    const isCreate = !gistId;
    const url = isCreate ? "https://api.github.com/gists" : `https://api.github.com/gists/${encodeURIComponent(gistId)}`;
    const res = await fetch(url, {
      method: isCreate ? "POST" : "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(isCreate ? { ...body, public: false } : body)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(formatGistError(res.status, data?.message));
    }
    if (isCreate && data.id) {
      state.gistConfig.gistId = data.id;
      saveGistConfig();
    }
    const timeStr = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    const wrongCount = Object.values(state.tamsMistakes).filter((m) => !m.resolved).length;
    const seenCount = state.tamsSeenIds.length;
    state.gistFeedback = {
      ok: true,
      message: `Đã lưu lên Cloud lúc ${timeStr} — ${wrongCount} câu sai, ${seenCount} câu đã làm${isCreate ? ` (Mã Gist mới: ${data.id})` : ""}`
    };
  } catch (err) {
    state.gistFeedback = { ok: false, message: `Lỗi lưu Cloud: ${err.message}` };
  } finally {
    state.gistLoading = false;
    render();
  }
}

async function pullProgressFromGist() {
  const token = (state.gistConfig.token || "").trim();
  const gistId = (state.gistConfig.gistId || "").trim();
  if (!gistId) {
    state.gistFeedback = { ok: false, message: "Vui lòng nhập Mã đồng bộ (Gist ID)." };
    render();
    return;
  }
  state.gistLoading = true;
  state.gistFeedback = null;
  render();

  try {
    const headers = { Accept: "application/vnd.github+json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, { headers });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(formatGistError(res.status, data?.message));
    }
    const file = data?.files?.[PROGRESS_GIST_FILENAME] || Object.values(data?.files || {})[0];
    if (!file || !file.content) {
      throw new Error(`Không tìm thấy ${PROGRESS_GIST_FILENAME} trong Gist.`);
    }
    const parsed = JSON.parse(file.content);
    const applied = applyProgressPayload(parsed);
    const timeStr = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    state.gistFeedback = applied.ok
      ? { ok: true, message: `Đã lấy tiến độ từ Cloud lúc ${timeStr} — ${applied.message}` }
      : applied;
  } catch (err) {
    state.gistFeedback = { ok: false, message: `Lỗi tải Cloud: ${err.message}` };
  } finally {
    state.gistLoading = false;
    render();
  }
}

// ==========================================
// UI Components & Screen Renderers
// ==========================================
function isTamsScreen() {
  return ["mock", "drill", "weakness"].includes(state.screen);
}

function renderEmptyTamsCard() {
  return `
    <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-6 text-center space-y-4">
      <div class="text-base sm:text-lg font-bold">Ngân hàng câu hỏi đang trống</div>
      <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
        Ngân hàng câu hỏi đang trống. Vui lòng nạp ít nhất 1 Batch JSON trong mục Dữ liệu &amp; Đồng bộ.
      </p>
      <div>
        <button type="button" data-nav="sync" class="px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold">
          Mở Dữ liệu &amp; Đồng bộ
        </button>
      </div>
    </div>
  `;
}

function renderTopBar() {
  const navTabCls = (active) =>
    active
      ? "px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1D4ED8] text-white"
      : "px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800";

  const intTabCls = (active) =>
    active
      ? "px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#15803D] text-white"
      : "px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800";

  return `
    <header class="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur">
      <div class="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
        <button type="button" data-nav="home" class="flex items-center gap-2.5 text-left min-w-0 group">
          <div class="w-8 h-8 rounded-lg bg-[#1D4ED8] text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">
            iOS
          </div>
          <div class="min-w-0">
            <div class="text-sm font-bold tracking-tight truncate group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA]">
              VNPT iOS Workbench
            </div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
              TAMS Exam (≥25/50) &amp; Interview Prep
            </div>
          </div>
        </button>

        <nav class="hidden md:flex items-center gap-1.5" aria-label="Primary Navigation">
          <button type="button" data-nav="home" class="${navTabCls(state.screen === "home")}">Trang chủ</button>
          <button type="button" data-nav="tams" class="${navTabCls(isTamsScreen())}">TAMS</button>
          <button type="button" data-nav="interview" class="${intTabCls(state.screen === "interview")}">Interview Prep</button>
        </nav>

        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-nav="sync"
            class="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              state.screen === "sync"
                ? "border-[#1D4ED8] bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300"
                : "border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            }"
          >
            Dữ liệu &amp; Đồng bộ
          </button>
          <button
            type="button"
            id="toggleThemeBtn"
            class="touch-target md:min-h-0 md:min-w-0 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E293B] hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            ${state.dark ? "Sáng" : "Tối"}
          </button>
        </div>
      </div>
    </header>
  `;
}

function renderMobileBottomNav() {
  const itemCls = (active, color = "text-[#1D4ED8] dark:text-[#60A5FA]") =>
    `flex-1 flex flex-col items-center justify-center touch-target py-1.5 text-[11px] font-semibold transition ${
      active ? color : "text-slate-500 dark:text-slate-400"
    }`;

  return `
    <nav class="md:hidden fixed bottom-0 inset-x-0 z-40 mobile-bottom-nav border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur flex items-center justify-around px-1" aria-label="Mobile Navigation">
      <button type="button" data-nav="home" class="${itemCls(state.screen === "home")}">
        <span class="text-base leading-none mb-0.5">⌂</span>
        <span>Trang chủ</span>
      </button>
      <button type="button" data-nav="tams" class="${itemCls(isTamsScreen())}">
        <span class="text-base leading-none mb-0.5">✓</span>
        <span>TAMS</span>
      </button>
      <button type="button" data-nav="interview" class="${itemCls(state.screen === "interview", "text-[#15803D] dark:text-emerald-400")}">
        <span class="text-base leading-none mb-0.5">🎙</span>
        <span>Interview</span>
      </button>
      <button type="button" data-nav="sync" class="${itemCls(state.screen === "sync")}">
        <span class="text-base leading-none mb-0.5">⇄</span>
        <span>Dữ liệu</span>
      </button>
    </nav>
  `;
}

function renderTamsSubNav() {
  const tab = (screenName, label) => `
    <button
      type="button"
      data-tams-subnav="${screenName}"
      class="px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
        state.screen === screenName
          ? "bg-[#1D4ED8] text-white"
          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
      }"
    >${label}</button>
  `;
  return `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
      <span class="text-xs font-mono font-bold text-[#1D4ED8] dark:text-[#60A5FA]">PHÂN HỆ TAMS</span>
      <div class="flex flex-wrap gap-1.5">
        ${tab("mock", "Mock Test")}
        ${tab("drill", "Topic Drill")}
        ${tab("weakness", "Weakness & Mistakes")}
      </div>
    </div>
  `;
}

function renderSettingsCard() {
  const presets = [10, 20, 30, 50];
  const estMinutes = Math.round((state.tamsSettings.questionCount * PACING_TARGET_SEC) / 60);
  return `
    <div class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-[#0F172A] p-4 space-y-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-xs sm:text-sm font-bold">Thiết lập dùng chung (Mock Test &amp; Topic Drill)</h3>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">
            Lưu tự động. Nhịp chuẩn 72s/câu (${state.tamsSettings.questionCount} câu ≈ ${estMinutes} phút).
          </p>
        </div>
        <label class="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
          <input type="checkbox" id="shuffleOptionsCheckbox" ${state.tamsSettings.shuffleOptions ? "checked" : ""} class="w-4 h-4 accent-[#1D4ED8]" />
          <span>Xáo trộn A/B/C/D</span>
        </label>
      </div>

      <div class="grid grid-cols-1 gap-3">
        <div class="space-y-1.5">
          <div class="text-xs font-semibold text-slate-600 dark:text-slate-300">Số lượng câu hỏi</div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${presets.map((num) => {
              const active = state.tamsSettings.questionCount === num;
              return `
                <button
                  type="button"
                  data-preset-count="${num}"
                  class="px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold border transition ${
                    active
                      ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                      : "border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E293B] hover:border-slate-400"
                  }"
                >${num} câu</button>
              `;
            }).join("")}
            <input
              type="number"
              id="customCountInput"
              min="1"
              max="220"
              value="${state.tamsSettings.questionCount}"
              aria-label="Số câu tùy chỉnh"
              class="w-20 px-2.5 py-1.5 rounded-lg text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E293B]"
            />
          </div>
        </div>

        <div class="space-y-1.5">
          <div class="text-xs font-semibold text-slate-600 dark:text-slate-300">Chế độ chọn &amp; trộn câu</div>
          <div class="space-y-1.5 text-xs">
            <label class="flex items-start gap-2 cursor-pointer">
              <input type="radio" name="shuffleModeRadio" value="stratified" ${state.tamsSettings.shuffleMode === "stratified" ? "checked" : ""} class="mt-0.5 accent-[#1D4ED8]" />
              <span><strong>Bốc phân tầng theo chủ đề:</strong> Đúng tỉ lệ 10 cụm (Swift 6, CodeReading 12, ...).</span>
            </label>
            <label class="flex items-start gap-2 cursor-pointer">
              <input type="radio" name="shuffleModeRadio" value="random" ${state.tamsSettings.shuffleMode === "random" ? "checked" : ""} class="mt-0.5 accent-[#1D4ED8]" />
              <span><strong>Trộn ngẫu nhiên toàn bộ:</strong> Xáo ngẫu nhiên toàn ngân hàng.</span>
            </label>
            <label class="flex items-start gap-2 cursor-pointer">
              <input type="radio" name="shuffleModeRadio" value="unseen_wrong" ${state.tamsSettings.shuffleMode === "unseen_wrong" ? "checked" : ""} class="mt-0.5 accent-[#1D4ED8]" />
              <span><strong>Ưu tiên câu chưa làm &amp; câu từng làm sai:</strong> Tập trung lỗ hổng trước.</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderHomeScreen() {
  const seenSet = new Set(state.tamsSeenIds);
  const unseenCount = state.tamsQuestions.filter((q) => !seenSet.has(q.id)).length;
  const tamsActiveMistakes = Object.values(state.tamsMistakes).filter((m) => !m.resolved).length;
  const intActiveMistakes = Object.values(state.intMistakes).filter((m) => !m.resolved).length;
  const hasSavedMock = Boolean(state.inProgressMock && Array.isArray(state.inProgressMock.questions) && state.inProgressMock.questions.length > 0);

  return `
    <div class="max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-5">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <!-- KHU VỰC A: THI TRẮC NGHIỆM TAMS -->
        <section class="rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-blue-100 text-[#1D4ED8] dark:bg-blue-950 dark:text-blue-300">
              KHU VỰC A • TRẮC NGHIỆM TAMS
            </span>
            <button type="button" data-nav="sync" class="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline">
              Dữ liệu &amp; Đồng bộ →
            </button>
          </div>

          <div>
            <h1 class="text-lg sm:text-xl font-bold">Thi trắc nghiệm tiếng Anh (Mốc đạt ≥ 25/50)</h1>
            <div class="grid grid-cols-3 gap-2 mt-3">
              <div class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] p-2.5 text-center">
                <div class="text-base sm:text-lg font-bold font-mono tabular-nums text-[#1D4ED8] dark:text-blue-400">${state.tamsQuestions.length} / 220</div>
                <div class="text-[11px] text-slate-500 dark:text-slate-400">Tổng câu</div>
              </div>
              <div class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] p-2.5 text-center">
                <div class="text-base sm:text-lg font-bold font-mono tabular-nums">${unseenCount}</div>
                <div class="text-[11px] text-slate-500 dark:text-slate-400">Chưa làm</div>
              </div>
              <div class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] p-2.5 text-center">
                <div class="text-base sm:text-lg font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">${tamsActiveMistakes}</div>
                <div class="text-[11px] text-slate-500 dark:text-slate-400">Sai chưa sửa</div>
              </div>
            </div>
          </div>

          <div class="space-y-2.5">
            <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-sm">Mock Test (${state.tamsSettings.questionCount} câu)</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Thi bấm giờ 72s/câu, ẩn nhãn chủ đề, tự lưu bài dở.</div>
              </div>
              <div class="flex items-center gap-2">
                ${
                  hasSavedMock
                    ? `<button type="button" id="resumeSavedMockBtn" class="px-3 py-2 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold">Tiếp tục</button>`
                    : ""
                }
                <button type="button" id="homeStartMockBtn" class="px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs font-semibold">
                  ${hasSavedMock ? "Đề mới" : "Vào Mock Test"}
                </button>
              </div>
            </div>

            <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-sm">Topic Drill</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Luyện 10 cụm chủ đề, xem giải thích EN trước khi mở từ khóa VI.</div>
              </div>
              <button type="button" id="homeOpenDrillBtn" class="px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs font-semibold">
                Vào Topic Drill
              </button>
            </div>

            <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-sm">Weakness &amp; Mistakes</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Thống kê % sai từng cụm &amp; luyện ngay 15 câu cụm yếu nhất.</div>
              </div>
              <button type="button" id="homeOpenWeaknessBtn" class="px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs font-semibold">
                Xem điểm yếu
              </button>
            </div>
          </div>

          ${renderSettingsCard()}
        </section>

        <!-- KHU VỰC B: INTERVIEW PREP -->
        <section class="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-emerald-100 text-[#15803D] dark:bg-emerald-950 dark:text-emerald-300">
              KHU VỰC B • INTERVIEW PREP
            </span>
            <span class="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              ${state.intScenarios.length} thẻ • ${state.intQuiz.length} câu
            </span>
          </div>

          <div>
            <h2 class="text-lg sm:text-xl font-bold">Phỏng vấn đối đáp tiếng Việt &amp; Tình huống thực tế</h2>
            <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              Tách biệt hoàn toàn ngân hàng dữ liệu và lịch sử lỗi với TAMS. Luyện phản xạ &amp; khung nói 60–90 giây.
            </p>
          </div>

          <div class="space-y-2.5">
            <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-sm">A) Scenario Card</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Mở từng lớp độc lập: khung 60–90s, keywords, bẫy hỏi xoáy, điểm yếu code.</div>
              </div>
              <button type="button" data-open-interview="scenarios" class="px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold">
                Mở Scenario Card
              </button>
            </div>

            <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-sm">B) Quiz Interview Prep (${intActiveMistakes} câu sai)</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Trắc nghiệm phản xạ tình huống kèm khung nói thành tiếng ngay.</div>
              </div>
              <button type="button" data-open-interview="quiz" class="px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold">
                Luyện phản xạ
              </button>
            </div>

            <div class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-sm">C) Phòng luyện nói 90s</div>
                <div class="text-xs text-slate-500 dark:text-slate-400">Đồng hồ vòng tròn SVG chia 3 mốc, chỉ hiện 3–4 cue bullets chống học vẹt.</div>
              </div>
              <button type="button" data-open-interview="speaking" class="px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold">
                Vào phòng nói
              </button>
            </div>
          </div>

          <div class="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="text-slate-500 dark:text-slate-400">Nạp Batch Interview &amp; Đồng bộ tiến độ Cloud</span>
            <button type="button" data-nav="sync" class="px-3 py-1.5 rounded-lg font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
              Dữ liệu &amp; Đồng bộ
            </button>
          </div>
        </section>
      </div>
    </div>
  `;
}

function renderMockScreen() {
  if (!state.inProgressMock && !state.mockSubmitted) {
    if (state.tamsQuestions.length === 0) {
      return `
        <div class="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-5">
          ${renderTamsSubNav()}
          ${renderEmptyTamsCard()}
        </div>
      `;
    }
    const actualCount = Math.min(state.tamsSettings.questionCount, state.tamsQuestions.length);
    return `
      <div class="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-5">
        ${renderTamsSubNav()}
        ${renderSettingsCard()}
        <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-5 sm:p-6 space-y-4">
          <h1 class="text-xl font-bold">Sẵn sàng bắt đầu Mock Test</h1>
          <p class="text-sm text-slate-600 dark:text-slate-300">
            Đề gồm <strong>${actualCount} câu</strong>, thời gian <strong>${formatClock(actualCount * PACING_TARGET_SEC)}</strong>. Nhãn chủ đề và độ khó sẽ được ẩn trong suốt lúc làm bài.
          </p>
          <button type="button" id="startMockNowBtn" class="px-5 py-3 rounded-lg bg-[#1D4ED8] hover:bg-blue-800 text-white text-sm font-semibold">
            Bắt đầu tính giờ
          </button>
        </div>
      </div>
    `;
  }

  if (state.inProgressMock && !state.mockSubmitted) {
    const list = state.inProgressMock.questions;
    const currentQ = list[state.mockCurrentIdx];
    const answeredCount = Object.keys(state.mockAnswers).length;
    const unansweredCount = list.length - answeredCount;
    const avgSec = answeredCount > 0 ? Math.round(state.mockElapsedSec / answeredCount) : 0;
    const showSlowAlert = state.mockSlowStreak >= SUSTAINED_SLOW_THRESHOLD && answeredCount >= 3;
    const progressPct = list.length ? Math.round((answeredCount / list.length) * 100) : 0;

    return `
      <div class="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4">
        <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-3 sm:gap-4">
            <div>
              <div class="text-[11px] uppercase text-slate-500 dark:text-slate-400">Còn lại</div>
              <div id="mockTimerText" class="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#1D4ED8] dark:text-[#60A5FA]">
                ${formatClock(state.mockRemainingSec)}
              </div>
            </div>
            <div class="h-8 w-px bg-slate-200 dark:bg-slate-700"></div>
            <div>
              <div class="text-[11px] uppercase text-slate-500 dark:text-slate-400">Đã chọn</div>
              <div class="text-sm sm:text-base font-bold font-mono tabular-nums">${answeredCount} / ${list.length}</div>
            </div>
            <div class="h-8 w-px bg-slate-200 dark:bg-slate-700"></div>
            <div>
              <div class="text-[11px] uppercase text-slate-500 dark:text-slate-400">Nhịp TB</div>
              <div id="mockPacingText" class="text-sm sm:text-base font-bold font-mono tabular-nums ${avgSec > PACING_TARGET_SEC && answeredCount >= 3 ? "text-amber-600 dark:text-amber-400" : ""}">
                ${avgSec}s / 72s
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              id="cancelExamBtn"
              class="min-h-[44px] flex-1 sm:flex-none px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs sm:text-sm font-semibold"
            >
              Hủy bài thi
            </button>
            <button
              type="button"
              id="submitExamBtn"
              class="min-h-[44px] flex-1 sm:flex-none px-4 py-2 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold"
            >
              Submit Exam
            </button>
          </div>
        </div>

        ${
          state.mockShowCancelConfirm
            ? `
              <div class="rounded-xl border-2 border-rose-500 bg-white dark:bg-[#1E293B] p-4 space-y-3">
                <div class="text-sm sm:text-base font-bold text-rose-600 dark:text-rose-400">Hủy bài thi hiện tại?</div>
                <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Toàn bộ đáp án đang chọn và đồng hồ của đề này sẽ bị xóa. Kết quả bài thi dở sẽ không được tính vào điểm số hay thống kê câu sai.
                </p>
                <div class="flex flex-wrap gap-2">
                  <button type="button" id="confirmCancelMockBtn" class="min-h-[44px] px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold">
                    Xác nhận hủy bài
                  </button>
                  <button type="button" id="dismissCancelMockBtn" class="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium">
                    Tiếp tục làm bài
                  </button>
                </div>
              </div>
            `
            : ""
        }

        ${
          state.mockShowSubmitConfirm
            ? `
              <div class="rounded-xl border-2 border-amber-500 bg-white dark:bg-[#1E293B] p-4 space-y-3">
                <div class="text-sm font-bold text-amber-700 dark:text-amber-400">Còn ${unansweredCount} câu chưa trả lời, bạn có chắc chắn muốn nộp bài không?</div>
                <div class="flex flex-wrap gap-2">
                  <button type="button" id="confirmSubmitMockBtn" class="min-h-[44px] px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold">Chắc chắn nộp</button>
                  <button type="button" id="cancelSubmitMockBtn" class="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium">Quay lại làm tiếp</button>
                </div>
              </div>
            `
            : ""
        }

        <!-- Mobile progress & horizontal strip -->
        <div class="lg:hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-3 space-y-2">
          <div class="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
            <span>Tiến độ ${answeredCount}/${list.length} (${progressPct}%)</span>
            <span>Vuốt để chọn câu</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div class="h-full bg-[#1D4ED8]" style="width:${progressPct}%"></div>
          </div>
          <div class="strip-scroll flex items-center gap-1.5 pb-1">
            ${list.map((item, idx) => {
              const isCur = idx === state.mockCurrentIdx;
              const isAns = state.mockAnswers[item.id] !== undefined;
              return `
                <button
                  type="button"
                  data-jump-q="${idx}"
                  class="w-9 h-9 shrink-0 rounded-lg font-mono text-xs font-semibold tabular-nums border ${
                    isCur
                      ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                      : isAns
                      ? "border-emerald-500/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                      : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                  }"
                >${idx + 1}</button>
              `;
            }).join("")}
          </div>
        </div>

        ${
          showSlowAlert
            ? `<div class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-4 py-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">Nhịp làm bài đang vượt quá 72 giây/câu (${avgSec}s/câu) liên tục. Hãy tăng tốc đọc lướt từ khóa!</div>`
            : ""
        }

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div class="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-4 min-w-0">
            <div class="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
              <span>CÂU ${state.mockCurrentIdx + 1} / ${list.length}</span>
              <span>${state.mockAnswers[currentQ.id] !== undefined ? "Đã chọn đáp án" : "Chưa trả lời"}</span>
            </div>

            <h2 class="text-base sm:text-lg font-semibold leading-snug break-words">${escapeHtml(currentQ.question)}</h2>

            ${
              currentQ.code
                ? `<div class="code-scroll-wrap rounded-lg bg-[#0F172A] text-slate-100 border border-slate-800"><pre class="code-block p-3.5 text-xs sm:text-sm font-mono leading-relaxed"><code>${escapeHtml(currentQ.code)}</code></pre></div>`
                : ""
            }

            <div class="space-y-2.5">
              ${currentQ.options.map((opt, idx) => {
                const selected = state.mockAnswers[currentQ.id] === idx;
                const letter = ["A", "B", "C", "D"][idx] || "";
                return `
                  <button
                    type="button"
                    data-mock-opt="${idx}"
                    class="w-full text-left p-3.5 sm:p-4 rounded-xl border transition flex items-start gap-3 ${
                      selected
                        ? "border-[#1D4ED8] dark:border-[#60A5FA] bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-[#1D4ED8]"
                        : "border-slate-200 dark:border-slate-700 hover:border-slate-400 bg-white dark:bg-[#0F172A]/40"
                    }"
                  >
                    <span class="w-6 h-6 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                      selected ? "bg-[#1D4ED8] text-white" : "bg-slate-100 dark:bg-slate-800"
                    }">${letter}</span>
                    <span class="text-sm leading-relaxed break-words min-w-0">${escapeHtml(opt)}</span>
                  </button>
                `;
              }).join("")}
            </div>

            <div class="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
              <button type="button" id="prevMockQBtn" ${state.mockCurrentIdx === 0 ? "disabled" : ""} class="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium disabled:opacity-40">Câu trước</button>
              <button type="button" id="nextMockQBtn" ${state.mockCurrentIdx === list.length - 1 ? "disabled" : ""} class="px-4 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold disabled:opacity-40">Câu tiếp</button>
            </div>
          </div>

          <aside class="hidden lg:block lg:col-span-4 sticky top-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4">
            <div class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">Ma trận câu hỏi</div>
            <div class="grid grid-cols-5 gap-1.5">
              ${list.map((item, idx) => {
                const isCur = idx === state.mockCurrentIdx;
                const isAns = state.mockAnswers[item.id] !== undefined;
                return `
                  <button
                    type="button"
                    data-jump-q="${idx}"
                    class="h-10 rounded-lg font-mono text-xs font-semibold tabular-nums border ${
                      isCur
                        ? "border-[#1D4ED8] bg-[#1D4ED8] text-white"
                        : isAns
                        ? "border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                    }"
                  >${idx + 1}</button>
                `;
              }).join("")}
            </div>
          </aside>
        </div>
      </div>
    `;
  }

  let score = 0;
  state.lastSubmittedQuestions.forEach((q) => {
    if (state.lastSubmittedAnswers[q.id] === q.answer) score++;
  });
  const passRate = state.lastSubmittedQuestions.length > 0 ? score / state.lastSubmittedQuestions.length : 0;

  return `
    <div class="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-5">
      ${renderTamsSubNav()}
      <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="text-xs font-mono uppercase text-slate-500 dark:text-slate-400">Kết quả bài làm</div>
          <div class="text-3xl font-bold font-mono tabular-nums mt-1">${score} / ${state.lastSubmittedQuestions.length}</div>
          <div class="text-sm font-semibold mt-1 ${passRate >= 0.5 ? "text-[#15803D] dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">
            ${passRate >= 0.5 ? "Đạt tỷ lệ ≥ 50% (Chuẩn mốc 25/50)" : "Dưới 50% — Cần ôn lại các câu sai bên dưới"}
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" id="retakeMockBtn" class="px-4 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold">Làm đề mới</button>
          <button type="button" data-nav="home" class="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium">Về trang chủ</button>
        </div>
      </div>

      <div class="space-y-4">
        ${state.lastSubmittedQuestions.map((q, idx) => {
          const picked = state.lastSubmittedAnswers[q.id];
          const ok = picked === q.answer;
          return `
            <div class="rounded-xl border ${ok ? "border-emerald-300 dark:border-emerald-800" : "border-rose-300 dark:border-rose-800"} bg-white dark:bg-[#1E293B] p-4 sm:p-5 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-mono font-bold ${ok ? "text-[#15803D] dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">
                  Câu ${idx + 1} • ${ok ? "ĐÚNG" : "SAI"}
                </span>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">${escapeHtml(q.topic)}</span>
                  <span class="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">${escapeHtml(q.level || "mid")}</span>
                </div>
              </div>
              <div class="font-semibold text-sm sm:text-base break-words">${escapeHtml(q.question)}</div>
              ${q.code ? `<div class="code-scroll-wrap rounded-lg bg-[#0F172A] text-slate-100"><pre class="code-block p-3 text-xs font-mono"><code>${escapeHtml(q.code)}</code></pre></div>` : ""}
              <div class="text-xs sm:text-sm space-y-1">
                <div>Bạn chọn: <strong>${picked !== undefined ? escapeHtml(q.options[picked]) : "(Bỏ trống)"}</strong></div>
                <div class="text-[#15803D] dark:text-emerald-400">Đáp án đúng: <strong>${escapeHtml(q.options[q.answer])}</strong></div>
              </div>
              ${q.explanationEn ? `<p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800">${escapeHtml(q.explanationEn)}</p>` : ""}
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

function renderDrillScreen() {
  if (state.tamsQuestions.length === 0) {
    return `
      <div class="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-5">
        ${renderTamsSubNav()}
        ${renderEmptyTamsCard()}
      </div>
    `;
  }

  if (!state.drillQueue.length) {
    const pool = state.tamsQuestions.filter((q) => q.topic === state.drillTopic);
    state.drillQueue = selectQuestionsBySettings(pool, state.drillLimitOverride || state.tamsSettings.questionCount, false);
    state.drillIndex = 0;
  }
  const q = state.drillQueue[state.drillIndex];
  const answered = state.drillSelectedOption !== null;
  const isRight = answered && q && state.drillSelectedOption === q.answer;

  return `
    <div class="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-5">
      ${renderTamsSubNav()}
      <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-sm font-bold">Topic Drill (Giới hạn ${state.drillLimitOverride || state.tamsSettings.questionCount} câu)</div>
          <div class="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">Câu ${state.drillQueue.length ? state.drillIndex + 1 : 0} / ${state.drillQueue.length}</div>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${TOPICS.map((t) => `
            <button
              type="button"
              data-pick-drill-topic="${escapeHtml(t)}"
              class="px-3 py-1.5 rounded-lg text-xs font-medium border ${
                t === state.drillTopic
                  ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                  : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              }"
            >${escapeHtml(t)}</button>
          `).join("")}
        </div>
      </div>

      ${
        q
          ? `
            <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-4">
              <div class="flex items-center justify-between text-xs">
                <span class="font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">${escapeHtml(q.topic)}</span>
                <span class="font-mono text-slate-500">${escapeHtml(q.level || "mid")}</span>
              </div>
              <h2 class="text-base sm:text-lg font-semibold leading-snug break-words">${escapeHtml(q.question)}</h2>
              ${q.code ? `<div class="code-scroll-wrap rounded-lg bg-[#0F172A] text-slate-100"><pre class="code-block p-3.5 text-xs sm:text-sm font-mono"><code>${escapeHtml(q.code)}</code></pre></div>` : ""}

              <div class="space-y-2.5">
                ${q.options.map((opt, idx) => {
                  const letter = ["A", "B", "C", "D"][idx] || "";
                  let cls = "border-slate-200 dark:border-slate-700 hover:border-slate-400";
                  if (answered) {
                    if (idx === q.answer) cls = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40";
                    else if (idx === state.drillSelectedOption) cls = "border-rose-500 bg-rose-50 dark:bg-rose-950/40";
                  }
                  return `
                    <button type="button" data-drill-opt="${idx}" ${answered ? "disabled" : ""} class="w-full text-left p-3.5 sm:p-4 rounded-xl border transition flex items-start gap-3 ${cls}">
                      <span class="w-6 h-6 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 bg-slate-100 dark:bg-slate-800">${letter}</span>
                      <span class="text-sm leading-relaxed break-words min-w-0">${escapeHtml(opt)}</span>
                    </button>
                  `;
                }).join("")}
              </div>

              ${
                answered
                  ? `
                    <div class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] p-4 space-y-3">
                      <div class="text-xs sm:text-sm font-bold ${isRight ? "text-[#15803D] dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">
                        ${isRight ? "Chính xác (Đã cập nhật trạng thái khắc phục nếu câu này từng sai)" : "Chưa đúng — Đã lưu vào Wrong Answers Bank"}
                      </div>
                      ${
                        q.explanationEn
                          ? `<div><div class="text-[11px] font-mono uppercase text-slate-500">Giải thích tiếng Anh (Đọc trước)</div><p class="text-xs sm:text-sm mt-1">${escapeHtml(q.explanationEn)}</p></div>`
                          : ""
                      }
                      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button type="button" id="toggleDrillViBtn" class="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E293B]">
                          ${state.drillShowKeywordsVi ? "Ẩn nghĩa tiếng Việt" : "Xem nghĩa tiếng Việt từ khóa"}
                        </button>
                        <button type="button" id="nextDrillQBtn" class="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold">
                          ${state.drillIndex < state.drillQueue.length - 1 ? "Câu tiếp theo" : "Luyện lại cụm này"}
                        </button>
                      </div>
                      ${
                        state.drillShowKeywordsVi
                          ? `<div class="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs sm:text-sm"><strong>Từ khóa (VI):</strong> ${escapeHtml(q.keywordsVi || "Chưa có dữ liệu từ khóa.")}</div>`
                          : ""
                      }
                    </div>
                  `
                  : ""
              }
            </div>
          `
          : `<div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-6 text-sm text-slate-500">Chưa có câu hỏi nào cho cụm chủ đề này.</div>`
      }
    </div>
  `;
}

function renderWeaknessScreen() {
  const stats = computeTamsWeaknessStats();
  const weakest = stats[0];
  const list = Object.values(state.tamsMistakes).sort((a, b) => Number(a.resolved) - Number(b.resolved) || (b.wrongCount || 1) - (a.wrongCount || 1));

  return `
    <div class="max-w-5xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-5">
      ${renderTamsSubNav()}
      <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-lg sm:text-xl font-bold">Phân tích điểm yếu TAMS &amp; Wrong Answers Bank</h1>
          <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
            Cụm đang yếu nhất: <strong>${escapeHtml(weakest ? weakest.topic : "Swift")}</strong> (${weakest ? weakest.errorRate : 0}% sai)
          </p>
        </div>
        <button type="button" id="drillWeakest15Btn" data-topic="${escapeHtml(weakest ? weakest.topic : "Swift")}" class="px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold">
          Luyện ngay 15 câu cụm yếu nhất
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${stats.map((s) => `
          <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-sm">${escapeHtml(s.topic)}</span>
              ${
                s.badge
                  ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      s.badge.tone === "danger"
                        ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    }">${escapeHtml(s.badge.label)}</span>`
                  : ""
              }
            </div>
            <div class="flex justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>Tỉ lệ sai: <strong class="text-slate-900 dark:text-white">${s.errorRate}%</strong></span>
              <span>Chưa khắc phục: ${s.activeCount}</span>
            </div>
            <div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div class="h-full ${s.errorRate > 35 ? "bg-rose-500" : s.errorRate >= 20 ? "bg-amber-500" : "bg-[#1D4ED8]"}" style="width:${s.errorRate}%"></div>
            </div>
          </div>
        `).join("")}
      </div>

      <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-5 space-y-3">
        <h2 class="text-base font-bold">Danh sách câu sai TAMS (${list.length})</h2>
        ${
          list.length === 0
            ? `<p class="text-sm text-slate-500">Chưa có câu sai nào được ghi nhận.</p>`
            : `
              <div class="divide-y divide-slate-200 dark:divide-slate-800">
                ${list.map((m) => {
                  const qObj = state.tamsQuestions.find((x) => x.id === m.id);
                  return `
                    <div class="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div class="min-w-0 flex-1">
                        <div class="text-sm font-medium break-words">${escapeHtml(qObj ? qObj.question : m.id)}</div>
                        <div class="text-xs font-mono text-slate-500 mt-0.5">${escapeHtml(m.topic)} • ${escapeHtml(m.level)} • Sai ${m.wrongCount} lần • ${escapeHtml((m.lastWrongAt || "").slice(0, 10))}</div>
                      </div>
                      <span class="px-2.5 py-1 rounded-md text-xs font-semibold ${
                        m.resolved
                          ? "bg-emerald-100 text-[#15803D] dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                      }">${m.resolved ? "Đã khắc phục" : "Cần ôn gấp"}</span>
                    </div>
                  `;
                }).join("")}
              </div>
            `
        }
      </div>
    </div>
  `;
}

function getSpeakingPhaseInfo(remainingSec) {
  const elapsed = 90 - remainingSec;
  if (elapsed >= 65) {
    return {
      phase: 3,
      label: "Mốc 3 (65–90s): Chốt kết quả & bài học rút ra",
      stroke: "#D97706"
    };
  }
  if (elapsed >= 20) {
    return {
      phase: 2,
      label: "Mốc 2 (20–65s): Đi thẳng luồng xử lý & bài toán khó",
      stroke: "#1D4ED8"
    };
  }
  return {
    phase: 1,
    label: "Mốc 1 (0–20s): Nêu bối cảnh & kiến trúc tổng quan",
    stroke: "#15803D"
  };
}

function renderInterviewScreen() {
  const subTabs = [
    { id: "scenarios", label: "A) Scenario Card" },
    { id: "quiz", label: "B) Quiz Phản Xạ" },
    { id: "speaking", label: "C) Phòng Luyện Nói 90s" }
  ];

  let contentHtml = "";

  if (state.intSubTab === "scenarios") {
    const categories = ["Tất cả", ...Array.from(new Set(state.intScenarios.map((s) => s.category)))];
    const filtered = state.scenarioCategory === "Tất cả"
      ? state.intScenarios
      : state.intScenarios.filter((s) => s.category === state.scenarioCategory);
    const safeIdx = filtered.length ? Math.min(state.scenarioIndex, filtered.length - 1) : 0;
    const card = filtered[safeIdx];

    contentHtml = `
      <div class="space-y-4">
        <div class="flex flex-wrap gap-1.5">
          ${categories.map((cat) => `
            <button type="button" data-sc-cat="${escapeHtml(cat)}" class="px-3 py-1.5 rounded-lg text-xs font-medium border ${
              cat === state.scenarioCategory
                ? "bg-[#15803D] text-white border-[#15803D]"
                : "border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E293B]"
            }">${escapeHtml(cat)}</button>
          `).join("")}
        </div>

        ${
          card
            ? `
              <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-5">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span class="px-2.5 py-1 rounded-md font-semibold bg-emerald-100 text-[#15803D] dark:bg-emerald-950 dark:text-emerald-300">${escapeHtml(card.category)}</span>
                  <span class="font-mono text-slate-500">Thẻ ${safeIdx + 1} / ${filtered.length}</span>
                </div>

                <div class="p-4 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                  <div class="text-[11px] font-mono uppercase text-slate-500 mb-1">Câu hỏi tình huống từ hội đồng</div>
                  <h2 class="text-base sm:text-lg font-bold leading-snug break-words">${escapeHtml(card.question)}</h2>
                </div>

                <div class="space-y-2.5">
                  <div class="text-xs font-semibold text-slate-500 dark:text-slate-400">Mặt sau — Accordion mở từng lớp độc lập:</div>

                  <div class="space-y-2">
                    <div class="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <button type="button" data-toggle-layer="framework" class="w-full px-4 py-2.5 text-left text-xs sm:text-sm font-semibold bg-slate-50 dark:bg-[#0F172A] flex items-center justify-between">
                        <span>1. Khung trả lời 60–90s (Tổng quan → Chi tiết → Thách thức → Giải quyết)</span>
                        <span>${state.scenarioLayers.framework ? "▼" : "▶"}</span>
                      </button>
                      ${
                        state.scenarioLayers.framework
                          ? `
                            <div class="p-4 border-t border-slate-200 dark:border-slate-700 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2 text-xs sm:text-sm">
                              <div><strong>1. Tổng quan:</strong> ${escapeHtml(card.framework.overview)}</div>
                              <div><strong>2. Chi tiết luồng xử lý:</strong> ${escapeHtml(card.framework.detail)}</div>
                              <div><strong>3. Thách thức kỹ thuật:</strong> ${escapeHtml(card.framework.challenge)}</div>
                              <div><strong>4. Cách giải quyết:</strong> ${escapeHtml(card.framework.solution)}</div>
                            </div>
                          `
                          : ""
                      }
                    </div>

                    <div class="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <button type="button" data-toggle-layer="keywords" class="w-full px-4 py-2.5 text-left text-xs sm:text-sm font-semibold bg-slate-50 dark:bg-[#0F172A] flex items-center justify-between">
                        <span>2. Từ khóa kỹ thuật cần bật ra</span>
                        <span>${state.scenarioLayers.keywords ? "▼" : "▶"}</span>
                      </button>
                      ${
                        state.scenarioLayers.keywords
                          ? `
                            <div class="p-3.5 border-t border-slate-200 dark:border-slate-700 bg-blue-50/50 dark:bg-blue-950/20 flex flex-wrap gap-2">
                              ${(card.keywords || []).map((kw) => `<span class="px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-white dark:bg-[#1E293B] border border-blue-200 dark:border-blue-700">${escapeHtml(kw)}</span>`).join("")}
                            </div>
                          `
                          : ""
                      }
                    </div>

                    <div class="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <button type="button" data-toggle-layer="followUp" class="w-full px-4 py-2.5 text-left text-xs sm:text-sm font-semibold bg-slate-50 dark:bg-[#0F172A] flex items-center justify-between">
                        <span>3. Câu hỏi xoáy tiếp theo &amp; cách xử lý trung thực</span>
                        <span>${state.scenarioLayers.followUp ? "▼" : "▶"}</span>
                      </button>
                      ${
                        state.scenarioLayers.followUp
                          ? `
                            <div class="p-4 border-t border-slate-200 dark:border-slate-700 bg-amber-50/50 dark:bg-amber-950/20 text-xs sm:text-sm">
                              ${escapeHtml(card.followUpTrap)}
                            </div>
                          `
                          : ""
                      }
                    </div>

                    <div class="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <button type="button" data-toggle-layer="weaknessDefense" class="w-full px-4 py-2.5 text-left text-xs sm:text-sm font-semibold bg-slate-50 dark:bg-[#0F172A] flex items-center justify-between">
                        <span>4. Cách trả lời khéo điểm yếu code thật</span>
                        <span>${state.scenarioLayers.weaknessDefense ? "▼" : "▶"}</span>
                      </button>
                      ${
                        state.scenarioLayers.weaknessDefense
                          ? `
                            <div class="p-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-[#0F172A] text-xs sm:text-sm">
                              ${escapeHtml(card.honestWeaknessDefense)}
                            </div>
                          `
                          : ""
                      }
                    </div>
                  </div>
                </div>

                <div class="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button type="button" id="prevScenarioBtn" ${safeIdx === 0 ? "disabled" : ""} class="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium disabled:opacity-40">Thẻ trước</button>
                  <button type="button" id="nextScenarioBtn" ${safeIdx >= filtered.length - 1 ? "disabled" : ""} class="px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs sm:text-sm font-semibold disabled:opacity-40">Thẻ tiếp theo</button>
                </div>
              </div>
            `
            : `
              <div class="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] text-center space-y-3">
                <div class="text-sm font-bold">Chưa có Scenario Card nào được nạp</div>
                <p class="text-xs text-slate-500">Vui lòng nạp Batch Interview 1 trong mục Dữ liệu &amp; Đồng bộ.</p>
                <button type="button" data-nav="sync" class="px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold">Mở Dữ liệu &amp; Đồng bộ</button>
              </div>
            `
        }
      </div>
    `;
  } else if (state.intSubTab === "quiz") {
    const groups = ["Tất cả", ...Array.from(new Set(["Tình huống thực tế", "Bẫy hỏi xoáy dự án", "Lấp lỗ hổng nền tảng", ...state.intQuiz.map((q) => q.group)]))];
    const pool = state.intQuizGroup === "Tất cả" ? state.intQuiz : state.intQuiz.filter((q) => q.group === state.intQuizGroup);
    if (!state.intQuizQueue.length && pool.length) {
      state.intQuizQueue = shuffleArray(pool).map((q) => prepareQuestionWithShuffledOptions(q, true));
      state.intQuizIndex = 0;
    }
    const cur = state.intQuizQueue[state.intQuizIndex];
    const answered = state.intQuizSelected !== null;
    const ok = answered && cur && state.intQuizSelected === cur.answer;
    const mistakeEntries = Object.values(state.intMistakes);

    contentHtml = `
      <div class="space-y-5">
        <div class="flex flex-wrap gap-1.5">
          ${groups.map((g) => `
            <button type="button" data-int-quiz-group="${escapeHtml(g)}" class="px-3 py-1.5 rounded-lg text-xs font-medium border ${
              g === state.intQuizGroup
                ? "bg-[#15803D] text-white border-[#15803D]"
                : "border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E293B]"
            }">${escapeHtml(g)}</button>
          `).join("")}
        </div>

        ${
          cur
            ? `
              <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-4">
                <div class="flex items-center justify-between text-xs">
                  <span class="px-2.5 py-1 rounded-md font-semibold bg-emerald-100 text-[#15803D] dark:bg-emerald-950 dark:text-emerald-300">${escapeHtml(cur.group)}</span>
                  <span class="font-mono text-slate-500">Câu ${state.intQuizIndex + 1} / ${state.intQuizQueue.length}</span>
                </div>

                <h2 class="text-base sm:text-lg font-bold leading-snug break-words">${escapeHtml(cur.question)}</h2>

                <div class="space-y-2.5">
                  ${cur.options.map((opt, idx) => {
                    const letter = ["A", "B", "C", "D"][idx] || "";
                    let cls = "border-slate-200 dark:border-slate-700 hover:border-slate-400";
                    if (answered) {
                      if (idx === cur.answer) cls = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40";
                      else if (idx === state.intQuizSelected) cls = "border-rose-500 bg-rose-50 dark:bg-rose-950/40";
                    }
                    return `
                      <button type="button" data-int-quiz-opt="${idx}" ${answered ? "disabled" : ""} class="w-full text-left p-3.5 sm:p-4 rounded-xl border transition flex items-start gap-3 ${cls}">
                        <span class="w-6 h-6 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 bg-slate-100 dark:bg-slate-800">${letter}</span>
                        <span class="text-sm leading-relaxed break-words min-w-0">${escapeHtml(opt)}</span>
                      </button>
                    `;
                  }).join("")}
                </div>

                ${
                  answered
                    ? `
                      <div class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] p-4 space-y-3">
                        <div class="text-xs sm:text-sm font-bold ${ok ? "text-[#15803D] dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">
                          ${ok ? "Chọn đúng hướng xử lý an toàn!" : "Chưa an toàn — Đã lưu vào danh sách câu sai Interview Prep"}
                        </div>
                        <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-200">${escapeHtml(cur.explanation)}</p>
                        <div class="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2">
                          <div class="text-xs font-bold text-[#15803D] dark:text-emerald-300">Khung nói 60–90 giây (Luyện nói thành tiếng ngay):</div>
                          <p class="text-xs sm:text-sm">${escapeHtml(cur.speakingFramework)}</p>
                          <div class="flex flex-wrap gap-1.5 pt-1">
                            ${(cur.keywords || []).map((k) => `<span class="px-2 py-0.5 rounded bg-white dark:bg-[#1E293B] text-[11px] font-mono border border-emerald-200 dark:border-emerald-800">${escapeHtml(k)}</span>`).join("")}
                          </div>
                        </div>
                        <div class="flex justify-end">
                          <button type="button" id="nextIntQuizBtn" class="px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs sm:text-sm font-semibold">
                            ${state.intQuizIndex < state.intQuizQueue.length - 1 ? "Câu phản xạ tiếp theo" : "Luyện lại từ đầu"}
                          </button>
                        </div>
                      </div>
                    `
                    : ""
                }
              </div>
            `
            : `
              <div class="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] text-center space-y-3">
                <div class="text-sm font-bold">Chưa có câu hỏi Quiz Phản Xạ nào</div>
                <p class="text-xs text-slate-500">Vui lòng nạp Batch Interview 2 trong mục Dữ liệu &amp; Đồng bộ.</p>
                <button type="button" data-nav="sync" class="px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold">Mở Dữ liệu &amp; Đồng bộ</button>
              </div>
            `
        }

        <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 space-y-2.5">
          <div class="text-sm font-bold">Câu sai riêng của Interview Prep (${mistakeEntries.length})</div>
          ${
            mistakeEntries.length === 0
              ? `<p class="text-xs text-slate-500">Chưa có câu sai nào.</p>`
              : `
                <div class="divide-y divide-slate-200 dark:divide-slate-800">
                  ${mistakeEntries.map((m) => {
                    const qObj = state.intQuiz.find((x) => x.id === m.id);
                    return `
                      <div class="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div class="min-w-0 flex-1">
                          <div class="font-medium break-words">${escapeHtml(qObj ? qObj.question : m.id)}</div>
                          <div class="text-slate-500 font-mono">Sai ${m.wrongCount} lần • ${escapeHtml((m.lastWrongAt || "").slice(0, 10))}</div>
                        </div>
                        <span class="px-2 py-0.5 rounded font-semibold ${m.resolved ? "bg-emerald-100 text-[#15803D] dark:bg-emerald-950 dark:text-emerald-300" : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"}">
                          ${m.resolved ? "Đã khắc phục" : "Cần luyện lại"}
                        </span>
                      </div>
                    `;
                  }).join("")}
                </div>
              `
          }
        </div>
      </div>
    `;
  } else {
    const sc = state.intScenarios[state.speakingScenarioIdx % Math.max(1, state.intScenarios.length)];
    const phaseInfo = getSpeakingPhaseInfo(state.speakingRemainingSec);
    const ratio = Math.max(0, Math.min(1, state.speakingRemainingSec / 90));
    const dashOffset = RING_CIRCUMFERENCE * (1 - ratio);

    contentHtml = `
      <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-5">
        <div class="flex flex-col items-center text-center space-y-3">
          <div class="text-xs font-mono uppercase text-[#15803D] dark:text-emerald-400">Phòng luyện nói 90 giây</div>

          <div class="relative w-44 h-44 flex items-center justify-center">
            <svg class="w-44 h-44 -rotate-90" viewBox="0 0 164 164">
              <circle
                cx="82"
                cy="82"
                r="${RING_RADIUS}"
                fill="none"
                stroke="currentColor"
                class="text-slate-200 dark:text-slate-700"
                stroke-width="10"
              />
              <circle
                id="speakingRingProgress"
                cx="82"
                cy="82"
                r="${RING_RADIUS}"
                fill="none"
                stroke="${phaseInfo.stroke}"
                stroke-width="10"
                stroke-linecap="round"
                stroke-dasharray="${RING_CIRCUMFERENCE}"
                stroke-dashoffset="${dashOffset}"
                class="ring-timer-progress"
              />
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center">
              <div id="speakingClockText" class="text-3xl font-bold font-mono tabular-nums">${formatClock(state.speakingRemainingSec)}</div>
              <div class="text-[11px] font-mono text-slate-500 dark:text-slate-400">/ 01:30</div>
            </div>
          </div>

          <div id="speakingPhaseLabel" class="text-sm font-bold">${escapeHtml(phaseInfo.label)}</div>

          <div class="flex flex-wrap items-center justify-center gap-2">
            <button type="button" id="toggleSpeakingTimerBtn" class="px-4 py-2 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold">
              ${state.speakingRunning ? "Tạm dừng" : "Bắt đầu bấm giờ"}
            </button>
            <button type="button" id="resetSpeakingTimerBtn" class="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium">
              Reset 90s
            </button>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2 text-[11px] font-mono">
          <div class="p-2 rounded-lg border ${phaseInfo.phase === 1 ? "border-[#15803D] bg-emerald-50 dark:bg-emerald-950/40 font-bold" : "border-slate-200 dark:border-slate-700 opacity-60"}">
            0–20s: Bối cảnh
          </div>
          <div class="p-2 rounded-lg border ${phaseInfo.phase === 2 ? "border-[#1D4ED8] bg-blue-50 dark:bg-blue-950/40 font-bold" : "border-slate-200 dark:border-slate-700 opacity-60"}">
            20–65s: Luồng xử lý
          </div>
          <div class="p-2 rounded-lg border ${phaseInfo.phase === 3 ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40 font-bold" : "border-slate-200 dark:border-slate-700 opacity-60"}">
            65–90s: Kết quả
          </div>
        </div>

        ${
          sc
            ? `
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-3">
                <div class="text-xs font-semibold text-[#15803D] dark:text-emerald-400">${escapeHtml(sc.category)}</div>
                <h2 class="text-base sm:text-lg font-bold break-words">${escapeHtml(sc.question)}</h2>
                <div class="space-y-1.5 pt-2">
                  <div class="text-xs font-semibold text-slate-500">Cue bullets (chỉ 3–4 từ khóa neo chống học vẹt):</div>
                  <ul class="list-disc pl-5 text-xs sm:text-sm space-y-1">
                    ${(sc.cues || []).slice(0, 4).map((c) => `<li>${escapeHtml(c)}</li>`).join("")}
                  </ul>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2">
                <button type="button" id="revealSpeakingFrameworkBtn" class="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium">
                  ${state.speakingRevealAnswer ? "Ẩn khung trả lời" : "Xem khung trả lời sau khi nói xong"}
                </button>
                <button type="button" id="nextSpeakingCardBtn" class="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold">
                  Chọn thẻ ngẫu nhiên khác
                </button>
              </div>

              ${
                state.speakingRevealAnswer
                  ? `
                    <div class="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-2 text-xs sm:text-sm">
                      <div><strong>1. Tổng quan:</strong> ${escapeHtml(sc.framework.overview)}</div>
                      <div><strong>2. Chi tiết:</strong> ${escapeHtml(sc.framework.detail)}</div>
                      <div><strong>3. Thách thức:</strong> ${escapeHtml(sc.framework.challenge)}</div>
                      <div><strong>4. Giải quyết:</strong> ${escapeHtml(sc.framework.solution)}</div>
                    </div>
                  `
                  : ""
              }
            `
            : `
              <div class="p-6 rounded-xl bg-slate-50 dark:bg-[#0F172A] text-center space-y-3">
                <div class="text-sm font-bold">Chưa có Scenario Card để luyện nói</div>
                <button type="button" data-nav="sync" class="px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold">Nạp Batch Interview 1</button>
              </div>
            `
        }
      </div>
    `;
  }

  return `
    <div class="max-w-5xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span class="text-xs font-mono font-bold text-[#15803D] dark:text-emerald-400">INTERVIEW PREP • ĐỐI ĐÁP TIẾNG VIỆT</span>
          <h1 class="text-lg sm:text-xl font-bold">Luyện phỏng vấn tình huống &amp; phản xạ nói</h1>
        </div>
        <div class="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
          ${subTabs.map((t) => `
            <button
              type="button"
              data-int-subtab="${t.id}"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                state.intSubTab === t.id
                  ? "bg-white dark:bg-[#1E293B] text-[#15803D] dark:text-emerald-300 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }"
            >${escapeHtml(t.label)}</button>
          `).join("")}
        </div>
      </div>

      ${contentHtml}
    </div>
  `;
}

function renderSyncScreen() {
  const totalTams = state.tamsQuestions.length;

  return `
    <div class="max-w-5xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span class="text-xs font-mono font-bold text-[#1D4ED8] dark:text-blue-400">QUẢN LÝ BATCH &amp; ĐỒNG BỘ TIẾN ĐỘ</span>
          <h1 class="text-lg sm:text-xl font-bold">Dữ liệu &amp; Đồng bộ</h1>
        </div>
        <button
          type="button"
          id="syncRepoBtn"
          ${state.repoSyncLoading ? "disabled" : ""}
          class="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E293B] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          ${state.repoSyncLoading ? "Đang tải từ Repo..." : "Tải lại các file Batch từ GitHub Repo"}
        </button>
      </div>

      ${
        state.repoSyncFeedback
          ? `<div class="rounded-xl border px-4 py-2.5 text-xs font-medium ${
              state.repoSyncFeedback.ok
                ? "border-emerald-300 bg-emerald-50 text-[#15803D] dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
            }">${escapeHtml(state.repoSyncFeedback.message)}</div>`
          : ""
      }

      <!-- KHỐI 1: NGÂN HÀNG CÂU HỎI TAMS (6 BATCH) -->
      <section class="rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="text-xs font-mono font-bold text-[#1D4ED8] dark:text-blue-400">KHỐI 1 • NGÂN HÀNG CÂU HỎI TAMS</div>
            <h2 class="text-base font-bold mt-0.5">Bảng 6 Batch TAMS (Nạp file nào ghi đè sạch Batch đó, giữ nguyên lịch sử câu sai)</h2>
          </div>
          <span class="px-3 py-1 rounded-lg text-xs font-mono font-bold tabular-nums bg-blue-100 text-[#1D4ED8] dark:bg-blue-950 dark:text-blue-300">
            Tổng hiện có: ${totalTams} / 220 câu
          </span>
        </div>

        ${
          state.tamsBatchFeedback
            ? `<div class="rounded-lg border px-3.5 py-2 text-xs font-medium ${
                state.tamsBatchFeedback.ok
                  ? "border-emerald-300 bg-emerald-50 text-[#15803D] dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
              }">${escapeHtml(state.tamsBatchFeedback.message)}</div>`
            : ""
        }

        <div class="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          ${TAMS_BATCHES.map((b) => {
            const count = getBatchQuestions(b).length;
            const loaded = count > 0;
            return `
              <div class="p-3.5 sm:p-4 bg-slate-50/50 dark:bg-[#0F172A]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="font-bold text-sm break-words">${escapeHtml(b.title)}</div>
                  <div class="text-xs font-mono text-slate-500 dark:text-slate-400">
                    ID: ${escapeHtml(b.idLabel)} • Chuẩn: ${b.target} câu
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 shrink-0">
                  <span class="px-2.5 py-1 rounded-md text-xs font-mono font-semibold tabular-nums ${
                    loaded
                      ? "bg-emerald-100 text-[#15803D] dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }">
                    ${loaded ? `Đã nạp đủ ${count}/${b.target} câu` : "Chưa nạp"}
                  </span>

                  <label class="min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer">
                    <span>Nạp file .json</span>
                    <input type="file" data-tams-batch-file="${b.key}" accept=".json,application/json" class="hidden" />
                  </label>

                  ${
                    loaded
                      ? `<button type="button" data-delete-tams-batch="${b.key}" class="min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold">Xóa</button>`
                      : ""
                  }
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </section>

      <!-- KHỐI 2: DỮ LIỆU INTERVIEW PREP -->
      <section class="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="text-xs font-mono font-bold text-[#15803D] dark:text-emerald-400">KHỐI 2 • DỮ LIỆU INTERVIEW PREP</div>
            <h2 class="text-base font-bold mt-0.5">Tách biệt hoàn toàn với TAMS (${state.intScenarios.length} thẻ • ${state.intQuiz.length} câu)</h2>
          </div>
        </div>

        ${
          state.intBatchFeedback
            ? `<div class="rounded-lg border px-3.5 py-2 text-xs font-medium ${
                state.intBatchFeedback.ok
                  ? "border-emerald-300 bg-emerald-50 text-[#15803D] dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
              }">${escapeHtml(state.intBatchFeedback.message)}</div>`
            : ""
        }

        <div class="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          <!-- Batch Interview 1 -->
          <div class="p-3.5 sm:p-4 bg-slate-50/50 dark:bg-[#0F172A]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="font-bold text-sm">Batch Interview 1: Scenario Cards (Tình huống thực tế)</div>
              <div class="text-xs font-mono text-slate-500 dark:text-slate-400">File repo: data/interview_scenarios.json</div>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <span class="px-2.5 py-1 rounded-md text-xs font-mono font-semibold tabular-nums ${
                state.intScenarios.length > 0
                  ? "bg-emerald-100 text-[#15803D] dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }">
                ${state.intScenarios.length > 0 ? `Đã nạp ${state.intScenarios.length} thẻ` : "Chưa nạp"}
              </span>
              <label class="min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer">
                <span>Nạp file .json</span>
                <input type="file" id="intScenariosFileInput" accept=".json,application/json" class="hidden" />
              </label>
              ${
                state.intScenarios.length > 0
                  ? `<button type="button" id="deleteIntScenariosBtn" class="min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold">Xóa</button>`
                  : ""
              }
            </div>
          </div>

          <!-- Batch Interview 2 -->
          <div class="p-3.5 sm:p-4 bg-slate-50/50 dark:bg-[#0F172A]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="font-bold text-sm">Batch Interview 2: Quiz Phản Xạ (Tình huống, Bẫy &amp; Nền tảng)</div>
              <div class="text-xs font-mono text-slate-500 dark:text-slate-400">File repo: data/interview_quiz.json</div>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <span class="px-2.5 py-1 rounded-md text-xs font-mono font-semibold tabular-nums ${
                state.intQuiz.length > 0
                  ? "bg-emerald-100 text-[#15803D] dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }">
                ${state.intQuiz.length > 0 ? `Đã nạp ${state.intQuiz.length} câu` : "Chưa nạp"}
              </span>
              <label class="min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer">
                <span>Nạp file .json</span>
                <input type="file" id="intQuizFileInput" accept=".json,application/json" class="hidden" />
              </label>
              ${
                state.intQuiz.length > 0
                  ? `<button type="button" id="deleteIntQuizBtn" class="min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold">Xóa</button>`
                  : ""
              }
            </div>
          </div>
        </div>
      </section>

      <!-- KHỐI 3: ĐỒNG BỘ TIẾN ĐỘ HỌC (CLOUD GIST & OFFLINE FILE) -->
      <section class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1E293B] p-4 sm:p-6 space-y-4">
        <div>
          <div class="text-xs font-mono font-bold text-[#15803D] dark:text-emerald-400">KHỐI 3 • ĐỒNG BỘ TIẾN ĐỘ HỌC (LAPTOP ↔ ĐIỆN THOẠI)</div>
          <h2 class="text-base font-bold mt-0.5">Chỉ đồng bộ câu sai, câu đã làm và cài đặt (không trộn ngân hàng câu hỏi)</h2>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold mb-1" for="gistTokenInput">GitHub Token (quyền gist)</label>
            <div class="flex gap-2">
              <input
                type="${state.gistShowToken ? "text" : "password"}"
                id="gistTokenInput"
                value="${escapeHtml(state.gistConfig.token)}"
                placeholder="ghp_..."
                class="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs font-mono border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              />
              <button type="button" id="toggleGistTokenBtn" class="px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700">
                ${state.gistShowToken ? "Ẩn" : "Hiện"}
              </button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold mb-1" for="gistIdInput">Mã đồng bộ (Gist ID)</label>
            <input
              type="text"
              id="gistIdInput"
              value="${escapeHtml(state.gistConfig.gistId)}"
              placeholder="Để trống nếu lưu lần đầu trên Laptop..."
              class="w-full px-3 py-2 rounded-lg text-xs font-mono border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            />
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Để trống ở lần Lưu đầu tiên trên Laptop, sau đó copy mã hiện ra sang Điện thoại.
            </p>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            id="pushGistBtn"
            ${state.gistLoading ? "disabled" : ""}
            class="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#15803D] hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
          >
            ${state.gistLoading ? "Đang xử lý..." : "Lưu tiến độ lên Cloud"}
          </button>
          <button
            type="button"
            id="pullGistBtn"
            ${state.gistLoading ? "disabled" : ""}
            class="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
          >
            Lấy tiến độ từ Cloud
          </button>
        </div>

        ${
          state.gistFeedback
            ? `<div class="text-xs sm:text-sm font-medium ${state.gistFeedback.ok ? "text-[#15803D] dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">${escapeHtml(state.gistFeedback.message)}</div>`
            : ""
        }

        <div class="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <span class="text-xs font-semibold text-slate-500 dark:text-slate-400">Chuyển tiến độ thủ công (Dự phòng Offline):</span>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="exportProgressBtn" class="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
              Xuất file tiến độ (.json)
            </button>
            <label class="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
              <span>Nhập file tiến độ (.json)</span>
              <input type="file" id="importProgressInput" accept=".json,application/json" class="hidden" />
            </label>
          </div>
        </div>
        ${
          state.progressFileFeedback
            ? `<div class="text-xs font-medium ${state.progressFileFeedback.ok ? "text-[#15803D] dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">${escapeHtml(state.progressFileFeedback.message)}</div>`
            : ""
        }
      </section>
    </div>
  `;
}

// ==========================================
// Main Render & Event Binding
// ==========================================
function render() {
  if (state.dark) document.documentElement.classList.add("dark");
  else document.documentElement.classList.remove("dark");
  saveJson(STORAGE_KEYS.THEME, state.dark);

  let screenHtml = "";
  if (state.screen === "home") screenHtml = renderHomeScreen();
  else if (state.screen === "mock") screenHtml = renderMockScreen();
  else if (state.screen === "drill") screenHtml = renderDrillScreen();
  else if (state.screen === "weakness") screenHtml = renderWeaknessScreen();
  else if (state.screen === "interview") screenHtml = renderInterviewScreen();
  else screenHtml = renderSyncScreen();

  document.getElementById("app").innerHTML = `
    ${renderTopBar()}
    <main class="flex-1 pb-20 md:pb-8">${screenHtml}</main>
    ${renderMobileBottomNav()}
  `;

  bindEvents();
}

function bindEvents() {
  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", () => {
      const target = el.getAttribute("data-nav");
      if (target === "tams") {
        state.screen = isTamsScreen() ? state.screen : "mock";
      } else {
        state.screen = target;
      }
      render();
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  });

  document.querySelectorAll("[data-tams-subnav]").forEach((el) => {
    el.addEventListener("click", () => {
      state.screen = el.getAttribute("data-tams-subnav");
      render();
    });
  });

  const themeBtn = document.getElementById("toggleThemeBtn");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      state.dark = !state.dark;
      render();
    });
  }

  // Settings
  document.querySelectorAll("[data-preset-count]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tamsSettings.questionCount = Number(btn.getAttribute("data-preset-count"));
      saveSettings();
      render();
    });
  });

  const customCountInput = document.getElementById("customCountInput");
  if (customCountInput) {
    customCountInput.addEventListener("change", (e) => {
      const val = Math.max(1, Math.min(220, Number(e.target.value) || 50));
      state.tamsSettings.questionCount = val;
      saveSettings();
      render();
    });
  }

  document.querySelectorAll('input[name="shuffleModeRadio"]').forEach((r) => {
    r.addEventListener("change", (e) => {
      state.tamsSettings.shuffleMode = e.target.value;
      saveSettings();
      render();
    });
  });

  const shuffleOptCb = document.getElementById("shuffleOptionsCheckbox");
  if (shuffleOptCb) {
    shuffleOptCb.addEventListener("change", (e) => {
      state.tamsSettings.shuffleOptions = e.target.checked;
      saveSettings();
      render();
    });
  }

  // Home actions
  const resumeSavedMockBtn = document.getElementById("resumeSavedMockBtn");
  if (resumeSavedMockBtn) {
    resumeSavedMockBtn.addEventListener("click", () => {
      state.mockSubmitted = false;
      state.mockShowCancelConfirm = false;
      state.mockShowSubmitConfirm = false;
      state.screen = "mock";
      render();
    });
  }

  const homeStartMockBtn = document.getElementById("homeStartMockBtn");
  if (homeStartMockBtn) homeStartMockBtn.addEventListener("click", startNewMockExam);

  const homeOpenDrillBtn = document.getElementById("homeOpenDrillBtn");
  if (homeOpenDrillBtn) homeOpenDrillBtn.addEventListener("click", () => startDrill(state.drillTopic, null));

  const homeOpenWeaknessBtn = document.getElementById("homeOpenWeaknessBtn");
  if (homeOpenWeaknessBtn) {
    homeOpenWeaknessBtn.addEventListener("click", () => {
      state.screen = "weakness";
      render();
    });
  }

  document.querySelectorAll("[data-open-interview]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.intSubTab = btn.getAttribute("data-open-interview");
      state.screen = "interview";
      render();
    });
  });

  // Mock Test
  const startMockNowBtn = document.getElementById("startMockNowBtn");
  if (startMockNowBtn) startMockNowBtn.addEventListener("click", startNewMockExam);

  const retakeMockBtn = document.getElementById("retakeMockBtn");
  if (retakeMockBtn) retakeMockBtn.addEventListener("click", startNewMockExam);

  document.querySelectorAll("[data-mock-opt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.inProgressMock) return;
      const cur = state.inProgressMock.questions[state.mockCurrentIdx];
      state.mockAnswers[cur.id] = Number(btn.getAttribute("data-mock-opt"));
      persistInProgressMock();
      render();
    });
  });

  const prevMockQBtn = document.getElementById("prevMockQBtn");
  if (prevMockQBtn) {
    prevMockQBtn.addEventListener("click", () => {
      if (state.mockCurrentIdx > 0) {
        state.mockCurrentIdx--;
        persistInProgressMock();
        render();
      }
    });
  }

  const nextMockQBtn = document.getElementById("nextMockQBtn");
  if (nextMockQBtn) {
    nextMockQBtn.addEventListener("click", () => {
      if (state.inProgressMock && state.mockCurrentIdx < state.inProgressMock.questions.length - 1) {
        state.mockCurrentIdx++;
        persistInProgressMock();
        render();
      }
    });
  }

  document.querySelectorAll("[data-jump-q]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.mockCurrentIdx = Number(btn.getAttribute("data-jump-q"));
      persistInProgressMock();
      render();
    });
  });

  const cancelExamBtn = document.getElementById("cancelExamBtn");
  if (cancelExamBtn) {
    cancelExamBtn.addEventListener("click", () => {
      state.mockShowSubmitConfirm = false;
      state.mockShowCancelConfirm = true;
      render();
    });
  }

  const confirmCancelMockBtn = document.getElementById("confirmCancelMockBtn");
  if (confirmCancelMockBtn) confirmCancelMockBtn.addEventListener("click", abandonMockExam);

  const dismissCancelMockBtn = document.getElementById("dismissCancelMockBtn");
  if (dismissCancelMockBtn) {
    dismissCancelMockBtn.addEventListener("click", () => {
      state.mockShowCancelConfirm = false;
      render();
    });
  }

  const submitExamBtn = document.getElementById("submitExamBtn");
  if (submitExamBtn) {
    submitExamBtn.addEventListener("click", () => {
      if (!state.inProgressMock) return;
      state.mockShowCancelConfirm = false;
      const unanswered = state.inProgressMock.questions.filter((q) => state.mockAnswers[q.id] === undefined).length;
      if (unanswered > 0) {
        state.mockShowSubmitConfirm = true;
        render();
      } else {
        submitMockExam();
      }
    });
  }

  const confirmSubmitMockBtn = document.getElementById("confirmSubmitMockBtn");
  if (confirmSubmitMockBtn) confirmSubmitMockBtn.addEventListener("click", submitMockExam);

  const cancelSubmitMockBtn = document.getElementById("cancelSubmitMockBtn");
  if (cancelSubmitMockBtn) {
    cancelSubmitMockBtn.addEventListener("click", () => {
      state.mockShowSubmitConfirm = false;
      render();
    });
  }

  // Drill
  document.querySelectorAll("[data-pick-drill-topic]").forEach((btn) => {
    btn.addEventListener("click", () => startDrill(btn.getAttribute("data-pick-drill-topic"), null));
  });

  document.querySelectorAll("[data-drill-opt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.drillSelectedOption !== null) return;
      const picked = Number(btn.getAttribute("data-drill-opt"));
      const q = state.drillQueue[state.drillIndex];
      state.drillSelectedOption = picked;
      if (picked === q.answer) recordTamsCorrectInDrill(q);
      else recordTamsWrong(q);
      render();
    });
  });

  const toggleDrillViBtn = document.getElementById("toggleDrillViBtn");
  if (toggleDrillViBtn) {
    toggleDrillViBtn.addEventListener("click", () => {
      state.drillShowKeywordsVi = !state.drillShowKeywordsVi;
      render();
    });
  }

  const nextDrillQBtn = document.getElementById("nextDrillQBtn");
  if (nextDrillQBtn) {
    nextDrillQBtn.addEventListener("click", () => {
      if (state.drillIndex < state.drillQueue.length - 1) {
        state.drillIndex++;
      } else {
        startDrill(state.drillTopic, state.drillLimitOverride);
        return;
      }
      state.drillSelectedOption = null;
      state.drillShowKeywordsVi = false;
      render();
    });
  }

  // Weakness
  const drillWeakest15Btn = document.getElementById("drillWeakest15Btn");
  if (drillWeakest15Btn) {
    drillWeakest15Btn.addEventListener("click", () => {
      startDrill(drillWeakest15Btn.getAttribute("data-topic") || "Swift", 15);
    });
  }

  // Interview Prep
  document.querySelectorAll("[data-int-subtab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.intSubTab = btn.getAttribute("data-int-subtab");
      render();
    });
  });

  document.querySelectorAll("[data-sc-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.scenarioCategory = btn.getAttribute("data-sc-cat");
      state.scenarioIndex = 0;
      state.scenarioLayers = { framework: false, keywords: false, followUp: false, weaknessDefense: false };
      render();
    });
  });

  document.querySelectorAll("[data-toggle-layer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-toggle-layer");
      state.scenarioLayers[key] = !state.scenarioLayers[key];
      render();
    });
  });

  const prevScenarioBtn = document.getElementById("prevScenarioBtn");
  if (prevScenarioBtn) {
    prevScenarioBtn.addEventListener("click", () => {
      if (state.scenarioIndex > 0) {
        state.scenarioIndex--;
        state.scenarioLayers = { framework: false, keywords: false, followUp: false, weaknessDefense: false };
        render();
      }
    });
  }

  const nextScenarioBtn = document.getElementById("nextScenarioBtn");
  if (nextScenarioBtn) {
    nextScenarioBtn.addEventListener("click", () => {
      state.scenarioIndex++;
      state.scenarioLayers = { framework: false, keywords: false, followUp: false, weaknessDefense: false };
      render();
    });
  }

  // Interview Quiz
  document.querySelectorAll("[data-int-quiz-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.intQuizGroup = btn.getAttribute("data-int-quiz-group");
      state.intQuizQueue = [];
      state.intQuizIndex = 0;
      state.intQuizSelected = null;
      render();
    });
  });

  document.querySelectorAll("[data-int-quiz-opt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.intQuizSelected !== null) return;
      const picked = Number(btn.getAttribute("data-int-quiz-opt"));
      const cur = state.intQuizQueue[state.intQuizIndex];
      state.intQuizSelected = picked;
      if (picked === cur.answer) {
        if (state.intMistakes[cur.id]) {
          state.intMistakes[cur.id].resolved = true;
          saveJson(STORAGE_KEYS.INT_MISTAKES, state.intMistakes);
        }
      } else {
        const prev = state.intMistakes[cur.id];
        state.intMistakes[cur.id] = {
          id: cur.id,
          wrongCount: (prev ? prev.wrongCount : 0) + 1,
          lastWrongAt: new Date().toISOString(),
          resolved: false
        };
        saveJson(STORAGE_KEYS.INT_MISTAKES, state.intMistakes);
      }
      render();
    });
  });

  const nextIntQuizBtn = document.getElementById("nextIntQuizBtn");
  if (nextIntQuizBtn) {
    nextIntQuizBtn.addEventListener("click", () => {
      if (state.intQuizIndex < state.intQuizQueue.length - 1) {
        state.intQuizIndex++;
      } else {
        const pool = state.intQuizGroup === "Tất cả" ? state.intQuiz : state.intQuiz.filter((q) => q.group === state.intQuizGroup);
        state.intQuizIndex = 0;
        state.intQuizQueue = shuffleArray(pool).map((q) => prepareQuestionWithShuffledOptions(q, true));
      }
      state.intQuizSelected = null;
      render();
    });
  }

  // Speaking Room
  const toggleSpeakingTimerBtn = document.getElementById("toggleSpeakingTimerBtn");
  if (toggleSpeakingTimerBtn) {
    toggleSpeakingTimerBtn.addEventListener("click", () => {
      if (state.speakingRemainingSec === 0) state.speakingRemainingSec = 90;
      state.speakingRunning = !state.speakingRunning;
      render();
    });
  }

  const resetSpeakingTimerBtn = document.getElementById("resetSpeakingTimerBtn");
  if (resetSpeakingTimerBtn) {
    resetSpeakingTimerBtn.addEventListener("click", () => {
      state.speakingRunning = false;
      state.speakingRemainingSec = 90;
      render();
    });
  }

  const revealSpeakingFrameworkBtn = document.getElementById("revealSpeakingFrameworkBtn");
  if (revealSpeakingFrameworkBtn) {
    revealSpeakingFrameworkBtn.addEventListener("click", () => {
      state.speakingRevealAnswer = !state.speakingRevealAnswer;
      render();
    });
  }

  const nextSpeakingCardBtn = document.getElementById("nextSpeakingCardBtn");
  if (nextSpeakingCardBtn) {
    nextSpeakingCardBtn.addEventListener("click", () => {
      if (state.intScenarios.length > 1) {
        let nextIdx = Math.floor(Math.random() * state.intScenarios.length);
        if (nextIdx === state.speakingScenarioIdx) nextIdx = (nextIdx + 1) % state.intScenarios.length;
        state.speakingScenarioIdx = nextIdx;
      }
      state.speakingRunning = false;
      state.speakingRemainingSec = 90;
      state.speakingRevealAnswer = false;
      render();
    });
  }

  // Sync & Batch screen
  const syncRepoBtn = document.getElementById("syncRepoBtn");
  if (syncRepoBtn) syncRepoBtn.addEventListener("click", () => syncFromRepoData(true));

  document.querySelectorAll("[data-tams-batch-file]").forEach((input) => {
    input.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const batchKey = input.getAttribute("data-tams-batch-file");
      const batchDef = TAMS_BATCHES.find((b) => b.key === batchKey);
      if (!batchDef) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.target.result || ""));
          const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : null;
          if (!list) {
            state.tamsBatchFeedback = { ok: false, message: "File JSON phải là mảng [...] hoặc object có trường questions." };
          } else {
            state.tamsBatchFeedback = importTamsBatch(batchDef, list);
          }
        } catch (err) {
          state.tamsBatchFeedback = { ok: false, message: `Lỗi cú pháp JSON: ${err.message}` };
        }
        render();
      };
      reader.readAsText(f);
    });
  });

  document.querySelectorAll("[data-delete-tams-batch]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const batchKey = btn.getAttribute("data-delete-tams-batch");
      const batchDef = TAMS_BATCHES.find((b) => b.key === batchKey);
      if (batchDef) deleteTamsBatch(batchDef);
    });
  });

  const intScenariosFileInput = document.getElementById("intScenariosFileInput");
  if (intScenariosFileInput) {
    intScenariosFileInput.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.target.result || ""));
          if (!Array.isArray(parsed)) {
            state.intBatchFeedback = { ok: false, message: "File Scenario Cards phải là một mảng JSON [...]." };
          } else {
            state.intBatchFeedback = importScenariosBatch(parsed);
          }
        } catch (err) {
          state.intBatchFeedback = { ok: false, message: `Lỗi cú pháp JSON: ${err.message}` };
        }
        render();
      };
      reader.readAsText(f);
    });
  }

  const deleteIntScenariosBtn = document.getElementById("deleteIntScenariosBtn");
  if (deleteIntScenariosBtn) {
    deleteIntScenariosBtn.addEventListener("click", () => {
      state.intScenarios = [];
      saveJson(STORAGE_KEYS.INT_SCENARIOS, []);
      state.intBatchFeedback = { ok: true, message: "Đã xóa toàn bộ Scenario Cards." };
      render();
    });
  }

  const intQuizFileInput = document.getElementById("intQuizFileInput");
  if (intQuizFileInput) {
    intQuizFileInput.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.target.result || ""));
          if (!Array.isArray(parsed)) {
            state.intBatchFeedback = { ok: false, message: "File Quiz Phản Xạ phải là một mảng JSON [...]." };
          } else {
            state.intBatchFeedback = importIntQuizBatch(parsed);
          }
        } catch (err) {
          state.intBatchFeedback = { ok: false, message: `Lỗi cú pháp JSON: ${err.message}` };
        }
        render();
      };
      reader.readAsText(f);
    });
  }

  const deleteIntQuizBtn = document.getElementById("deleteIntQuizBtn");
  if (deleteIntQuizBtn) {
    deleteIntQuizBtn.addEventListener("click", () => {
      state.intQuiz = [];
      state.intQuizQueue = [];
      saveJson(STORAGE_KEYS.INT_QUIZ, []);
      state.intBatchFeedback = { ok: true, message: "Đã xóa toàn bộ Quiz Phản Xạ." };
      render();
    });
  }

  // Gist Progress Sync
  const gistTokenInput = document.getElementById("gistTokenInput");
  if (gistTokenInput) {
    gistTokenInput.addEventListener("input", (e) => {
      state.gistConfig.token = e.target.value;
      saveGistConfig();
    });
  }
  const gistIdInput = document.getElementById("gistIdInput");
  if (gistIdInput) {
    gistIdInput.addEventListener("input", (e) => {
      state.gistConfig.gistId = e.target.value;
      saveGistConfig();
    });
  }
  const toggleGistTokenBtn = document.getElementById("toggleGistTokenBtn");
  if (toggleGistTokenBtn) {
    toggleGistTokenBtn.addEventListener("click", () => {
      state.gistShowToken = !state.gistShowToken;
      render();
    });
  }
  const pushGistBtn = document.getElementById("pushGistBtn");
  if (pushGistBtn) pushGistBtn.addEventListener("click", pushProgressToGist);

  const pullGistBtn = document.getElementById("pullGistBtn");
  if (pullGistBtn) pullGistBtn.addEventListener("click", pullProgressFromGist);

  // Offline Progress File
  const exportProgressBtn = document.getElementById("exportProgressBtn");
  if (exportProgressBtn) {
    exportProgressBtn.addEventListener("click", () => {
      downloadJsonFile(PROGRESS_GIST_FILENAME, buildProgressPayload());
    });
  }

  const importProgressInput = document.getElementById("importProgressInput");
  if (importProgressInput) {
    importProgressInput.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.target.result || ""));
          const res = applyProgressPayload(parsed);
          state.progressFileFeedback = res.ok
            ? { ok: true, message: `Đã nhập tiến độ thành công (${res.message}).` }
            : res;
        } catch (err) {
          state.progressFileFeedback = { ok: false, message: `Lỗi đọc file tiến độ: ${err.message}` };
        }
        render();
      };
      reader.readAsText(f);
    });
  }
}

// ==========================================
// 1-Second Timers (Mock Test & Speaking Room)
// ==========================================
setInterval(() => {
  if (state.screen === "mock" && state.inProgressMock && !state.mockSubmitted) {
    state.mockRemainingSec = Math.max(0, state.mockRemainingSec - 1);
    state.mockElapsedSec += 1;
    const answered = Object.keys(state.mockAnswers).length;
    if (answered > 0) {
      const avg = state.mockElapsedSec / answered;
      if (avg > PACING_TARGET_SEC) state.mockSlowStreak += 1;
      else state.mockSlowStreak = Math.max(0, state.mockSlowStreak - 1);
      const pacingEl = document.getElementById("mockPacingText");
      if (pacingEl) pacingEl.textContent = `${Math.round(avg)}s / 72s`;
    }
    const clockEl = document.getElementById("mockTimerText");
    if (clockEl) clockEl.textContent = formatClock(state.mockRemainingSec);
    persistInProgressMock();
    if (state.mockRemainingSec <= 0) submitMockExam();
  }

  if (state.screen === "interview" && state.intSubTab === "speaking" && state.speakingRunning) {
    state.speakingRemainingSec = Math.max(0, state.speakingRemainingSec - 1);
    const phaseInfo = getSpeakingPhaseInfo(state.speakingRemainingSec);
    const ratio = Math.max(0, Math.min(1, state.speakingRemainingSec / 90));
    const dashOffset = RING_CIRCUMFERENCE * (1 - ratio);

    const clockEl = document.getElementById("speakingClockText");
    const ringEl = document.getElementById("speakingRingProgress");
    const phaseEl = document.getElementById("speakingPhaseLabel");

    if (clockEl) clockEl.textContent = formatClock(state.speakingRemainingSec);
    if (ringEl) {
      ringEl.setAttribute("stroke-dashoffset", String(dashOffset));
      ringEl.setAttribute("stroke", phaseInfo.stroke);
    }
    if (phaseEl) phaseEl.textContent = phaseInfo.label;

    if (state.speakingRemainingSec === 0) {
      state.speakingRunning = false;
      render();
    } else if (state.speakingRemainingSec === 70 || state.speakingRemainingSec === 25) {
      render();
    }
  }
}, 1000);

// Initial render + Tier 1 bootstrap fetch from ./data/
render();
if (
  !localStorage.getItem(STORAGE_KEYS.DATA_BOOTSTRAPPED) ||
  (state.tamsQuestions.length === 0 && state.intScenarios.length === 0 && state.intQuiz.length === 0)
) {
  syncFromRepoData(false);
}
