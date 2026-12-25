import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { api } from "./api";
import { holdAudioSession, releaseAudioSession } from "./tts-audio";

// 全局朗读播放器：全站唯一一条 TTS 引擎 + 最大化朗读页 / 左下角最小化悬浮球。
// 脱离 PageLayers 挂在主路由外，跨页续播、不受层栈转场/inert/transform 影响，也不往历史栈堆层。
// 阅读器与播放页共用 prefs（localStorage reader-prefs）与同一句级队列，因此高亮与进度一一对应。

export type ThemeId = "dark" | "paper" | "star" | "green" | "gray";
export interface Prefs {
  fontSize: number;
  lineHeight: number;
  theme: ThemeId;
  rate?: number; // TTS 语速 0.5-1.5
  voiceURI?: string; // TTS 发音人
}
export interface ThemeSpec {
  bg: string;
  text: string;
  sub: string;
  dark: boolean;
}

export const PRESETS: Record<Exclude<ThemeId, "custom">, { name: string; spec: ThemeSpec }> = {
  dark: { name: "暗色", spec: { bg: "#171717", text: "#e5e5e5", sub: "rgba(229,229,229,.45)", dark: true } },
  paper: { name: "羊皮纸", spec: { bg: "#f5efdc", text: "#3b3021", sub: "rgba(59,48,33,.55)", dark: false } },
  star: { name: "星空蓝", spec: { bg: "#141f33", text: "#c7d3e8", sub: "rgba(199,211,232,.5)", dark: true } },
  green: { name: "护眼绿", spec: { bg: "#cfe6cf", text: "#2b3a2c", sub: "rgba(43,58,44,.55)", dark: false } },
  gray: { name: "柔和灰", spec: { bg: "#e4e4e1", text: "#3a3a3a", sub: "rgba(58,58,58,.55)", dark: false } },
};

export const resolveTheme = (p: Prefs): ThemeSpec => PRESETS[p.theme]?.spec ?? PRESETS.dark.spec;

export const loadPrefs = (): Prefs => {
  try {
    return { fontSize: 18, lineHeight: 1.7, theme: "dark" as ThemeId, ...JSON.parse(localStorage.getItem("reader-prefs") ?? "{}") };
  } catch {
    return { fontSize: 18, lineHeight: 1.7, theme: "dark" };
  }
};

// 分句：与阅读器完全同源（朗读与高亮都以句为单位，段落下标/句下标一一对应）
const SENT_RE = /[^。！？!?…]+[。！？!?…]*[”’"'」』）)]*/g;
export const splitSentences = (text: string): string[] => {
  const out = (text.match(SENT_RE) ?? []).filter((s) => s.trim());
  return out.length ? out : [text];
};
export const splitParas = (content: string): string[] => content.split("\n").filter((p) => p.trim());

// 可选发音人：只要中文；排除 iOS 内置 Eloquence 系列（机械音明显）；按 voiceURI 去重
export const isZhVoice = (v: SpeechSynthesisVoice) => /^zh/i.test(v.lang) && !/eloquence/i.test(v.voiceURI);
export const dedupZhVoices = (voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] => {
  const seen = new Set<string>();
  return voices.filter((v) => isZhVoice(v) && !seen.has(v.voiceURI) && seen.add(v.voiceURI));
};
// 同名发音人的区分标签（优化版/高级版/Siri 等只体现在 voiceURI 上）
export const voiceTag = (v: SpeechSynthesisVoice): string => {
  const uri = v.voiceURI.toLowerCase();
  if (uri.includes("enhanced")) return "优化版";
  if (uri.includes("premium")) return "高级版";
  if (uri.includes("siri")) return "Siri";
  if (uri.includes("compact") || uri.includes("ttsbundle")) return "标准版";
  return uri.split(/[.:]/).filter(Boolean).pop() ?? v.voiceURI;
};
export const dupVoiceNames = (voices: SpeechSynthesisVoice[]): Set<string> => {
  const counts = new Map<string, number>();
  for (const v of voices) counts.set(v.name, (counts.get(v.name) ?? 0) + 1);
  return new Set([...counts].filter(([, n]) => n > 1).map(([n]) => n));
};

export type PlayerMode = "hidden" | "min" | "max";
export type SleepMode = "off" | "chapter" | number; // number = 分钟数
export interface PlayerSession {
  bookId: number;
  name: string;
  cover: string;
  chapterIdx: number;
  chapters: { idx: number; title: string }[];
  title: string;
  content: string;
}
export interface SentItem {
  p: number;
  s: number;
  text: string;
}
export interface PageOrigin {
  bookId: number;
  chapterIdx: number;
  startP?: number;
  startS?: number;
}

interface PlayerCtx {
  prefs: Prefs;
  setPrefs: Dispatch<SetStateAction<Prefs>>;
  voices: SpeechSynthesisVoice[];
  zhVoices: SpeechSynthesisVoice[];
  dupNames: Set<string>;
  voiceTag: typeof voiceTag;
  mode: PlayerMode;
  loading: boolean; // 会话数据请求中：浮层先出、仅播放按钮显示旋转 loading
  readerChrome: boolean; // 阅读器工具栏（含底部章节进度条）是否显示，悬浮框据此联动底距
  setReaderChrome: (show: boolean) => void;
  onReaderPage: boolean; // 当前是否处于章节阅读页，控制「去朗读页 / 从本页读」显隐
  setOnReaderPage: (on: boolean) => void;
  playing: boolean;
  session: PlayerSession | null;
  spoken: { p: number; s: number } | null; // 当前句（阅读器据此高亮，需先 isReading 判定同书同章）
  isReading: (bookId: number, chapterIdx: number) => boolean;
  qi: number;
  queue: SentItem[];
  sleepMode: SleepMode;
  sleepLeft: number;
  toast: string;
  openMax: (opts?: { bookId?: number; chapterIdx?: number }) => void;
  minimize: () => void;
  close: () => void;
  startFrom: (opts: { bookId: number; chapterIdx: number; startP?: number; startS?: number; maximize?: boolean }) => Promise<void>;
  setPageOrigin: (fn: (() => PageOrigin | null) | null) => void; // 阅读器注册当前可视/选中句起点，供悬浮框「从本页读」使用
  readFromPage: () => void;
  toggle: () => void;
  jumpTo: (target: number) => void;
  restartChapter: () => void;
  goChapter: (to: number, autoPlay?: boolean) => Promise<void>;
  setSleep: (m: SleepMode) => void;
  setRate: (rate: number) => void;
  setVoice: (uri: string) => void;
}

const PlayerContext = createContext<PlayerCtx | null>(null);
export function usePlayer(): PlayerCtx {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside PlayerProvider");
  return ctx;
}

const fmtSec = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

// 朗读页状态持久化：刷新后恢复展示态、会话/正文、句进度与定时；playing 不恢复（浏览器 TTS 需用户手势起播）
const PLAYER_STATE_KEY = "reader-player-state";
interface SavedPlayerState {
  mode: Exclude<PlayerMode, "hidden">;
  session: PlayerSession;
  qi: number;
  sleepMode: SleepMode;
  sleepUntil: number | null;
}
const loadPlayerState = (): SavedPlayerState | null => {
  try {
    const raw = localStorage.getItem(PLAYER_STATE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if ((d?.mode !== "min" && d.mode !== "max") || typeof d.session?.bookId !== "number" || typeof d.session?.content !== "string") return null;
    const sleepMode: SleepMode = d.sleepMode === "chapter" ? "chapter" : "off";
    const validUntil = typeof d.sleepUntil === "number" && d.sleepUntil > Date.now();
    return {
      mode: d.mode,
      session: d.session,
      qi: Math.max(0, Number(d.qi) || 0),
      sleepMode: sleepMode === "chapter" ? "chapter" : validUntil && typeof d.sleepMode === "number" ? d.sleepMode : "off",
      sleepUntil: sleepMode === "chapter" ? null : validUntil ? d.sleepUntil : null,
    };
  } catch {
    return null;
  }
};

// 由 (startP, startS) 换算出句级队列的下标；不传则回 0
const flatIndex = (content: string, startP?: number, startS?: number): number => {
  if (startP == null) return 0;
  const paraSents = splitParas(content).map(splitSentences);
  if (!paraSents.length) return 0;
  const p = Math.max(0, Math.min(paraSents.length - 1, startP));
  let qi = 0;
  for (let i = 0; i < p; i++) qi += paraSents[i].length;
  return qi + Math.min(Math.max(0, startS ?? 0), Math.max(0, paraSents[p].length - 1));
};

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [saved] = useState(loadPlayerState);
  const [mode, setMode] = useState<PlayerMode>(saved?.mode ?? "hidden");
  const [loading, setLoading] = useState(false);
  const [readerChrome, setReaderChrome] = useState(false);
  const [onReaderPage, setOnReaderPage] = useState(false);
  const [playing, setPlaying] = useState(false); // 恢复后保持暂停，点播放才从保存的进度续播
  const [session, setSession] = useState<PlayerSession | null>(saved?.session ?? null);
  const [qi, setQi] = useState(saved?.qi ?? 0);
  const [sleepMode, setSleepMode] = useState<SleepMode>(saved?.sleepMode ?? "off");
  const [sleepUntil, setSleepUntil] = useState<number | null>(saved?.sleepUntil ?? null);
  const [sleepLeft, setSleepLeft] = useState(0);
  const [toast, setToast] = useState("");

  const zhVoices = useMemo(() => dedupZhVoices(voices), [voices]);
  const dupNames = useMemo(() => dupVoiceNames(zhVoices), [zhVoices]);
  const paras = useMemo(() => (session ? splitParas(session.content) : []), [session]);
  const queue = useMemo<SentItem[]>(() => {
    const q: SentItem[] = [];
    paras.forEach((p, i) => splitSentences(p).forEach((text, s) => q.push({ p: i, s, text })));
    return q;
  }, [paras]);

  // 最新值放 ref：utterance 的异步回调与看门狗里读到的永远是当前状态，不闭包捕获旧值
  const refs = useRef({ session, playing, prefs, voices, sleepMode });
  refs.current = { session, playing, prefs, voices, sleepMode };
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const qiRef = useRef(qi);
  qiRef.current = qi;
  const speakAtRef = useRef<(target: number, runId: number) => void>(() => {});
  const goChapterRef = useRef<(to: number, autoPlay?: boolean) => Promise<void>>(async () => {});
  const pendingAutoPlay = useRef(false);
  const loadSeq = useRef(0);

  // TTS 引擎卡死自愈（同原阅读器）：runId 隔离旧回调，curUtter 持引用防 GC，3s 起播看门狗重试一次
  const runRef = useRef(0);
  const wdt = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wdtRetried = useRef(false);
  const curUtter = useRef<SpeechSynthesisUtterance | null>(null);

  const clearWatchdog = () => {
    if (wdt.current) {
      clearTimeout(wdt.current);
      wdt.current = null;
    }
  };
  const cancelEngine = useCallback(() => {
    runRef.current += 1;
    clearWatchdog();
    curUtter.current = null;
    const synth = window.speechSynthesis;
    if (synth) {
      try {
        synth.resume(); // 对 paused 状态的队列直接 cancel 可能无效
        synth.cancel();
      } catch {}
    }
  }, []);

  const speakAt = useCallback(
    (target: number, runId: number) => {
      if (runId !== runRef.current) return;
      clearWatchdog();
      const q = queueRef.current;
      const cur = refs.current;
      if (target >= q.length) {
        setQi(q.length);
        setPlaying(false);
        if (cur.sleepMode === "chapter") {
          setSleepMode("off");
          setSleepUntil(null);
          setToast("定时：本章已读完");
          releaseAudioSession();
          return;
        }
        const ses = cur.session;
        if (ses && ses.chapters.some((c) => c.idx === ses.chapterIdx + 1)) {
          void goChapterRef.current(ses.chapterIdx + 1, true);
        } else {
          releaseAudioSession();
          setToast("已读完本书最后一章");
        }
        return;
      }
      setQi(target);
      const item = q[target];
      const synth = window.speechSynthesis;
      if (!synth) return;
      const voice = cur.voices.find((v) => v.voiceURI === cur.prefs.voiceURI) ?? null;
      const u = new SpeechSynthesisUtterance(item.text);
      curUtter.current = u;
      u.lang = voice?.lang ?? "zh-CN";
      if (voice) u.voice = voice;
      u.rate = cur.prefs.rate ?? 1;
      u.onstart = () => {
        if (runId !== runRef.current) return;
        clearWatchdog();
        wdtRetried.current = false;
        // onend 偶发不触发（Chrome/Safari 老毛病）：按文本长度估时兜底放行下一句
        wdt.current = setTimeout(() => {
          if (runId !== runRef.current) return;
          cancelEngine();
          speakAtRef.current(target + 1, runRef.current);
        }, Math.max(4000, item.text.length * 600) / (cur.prefs.rate ?? 1));
      };
      u.onend = () => {
        if (runId !== runRef.current) return;
        clearWatchdog();
        speakAtRef.current(target + 1, runId);
      };
      u.onerror = () => {
        if (runId !== runRef.current) return;
        clearWatchdog();
        setPlaying(false);
        releaseAudioSession();
        setToast("语音引擎无响应，请完全退出浏览器后重试");
      };
      synth.resume();
      synth.speak(u);
      // 起播看门狗：3s 内 onstart 没来 = 引擎假死，cancel 后重试本句一次
      wdt.current = setTimeout(() => {
        if (runId !== runRef.current) return;
        if (wdtRetried.current) {
          setPlaying(false);
          releaseAudioSession();
          setToast("语音引擎无响应，请完全退出浏览器后重试");
          return;
        }
        wdtRetried.current = true;
        cancelEngine();
        speakAtRef.current(target, runRef.current);
      }, 3000);
    },
    [cancelEngine],
  );
  speakAtRef.current = speakAt;

  const play = useCallback(() => {
    if (!refs.current.session) return;
    holdAudioSession();
    cancelEngine();
    setPlaying(true);
    speakAtRef.current(qiRef.current, runRef.current);
  }, [cancelEngine]);

  const pause = useCallback(() => {
    cancelEngine();
    setPlaying(false);
    releaseAudioSession();
  }, [cancelEngine]);

  // 异步载入 (bookId, chapterIdx) 并按需起播；seq 防竞态（快速切章/关闭时作废旧响应）
  const loadSession = useCallback(
    async (bookId: number, chapterIdx: number, opts: { autoPlay: boolean; mode: PlayerMode; startP?: number; startS?: number }) => {
      const seq = ++loadSeq.current;
      // 先立即切到目标展示态并显示 loading，不等三个接口回来（点「朗读」秒出悬浮框）
      setMode(opts.mode);
      setLoading(true);
      try {
        const [info, content, cat] = await Promise.all([
          api<{ name: string; cover: string }>(`/api/books/${bookId}`),
          api<{ idx: number; title: string; content: string }>(`/api/books/${bookId}/content/${chapterIdx}`),
          api<{ chapters: { idx: number; title: string }[] }>(`/api/books/${bookId}/category`).catch(() => ({ chapters: [] as { idx: number; title: string }[] })),
        ]);
        if (seq !== loadSeq.current) return;
        const target = flatIndex(content.content, opts.startP, opts.startS);
        cancelEngine();
        setSession({
          bookId,
          name: info.name,
          cover: info.cover ?? "",
          chapterIdx,
          chapters: cat.chapters ?? [],
          title: content.title,
          content: content.content,
        });
        setQi(target);
        qiRef.current = target;
        setPlaying(opts.autoPlay);
        pendingAutoPlay.current = opts.autoPlay;
        if (opts.autoPlay) holdAudioSession();
        else releaseAudioSession();
      } catch (e: any) {
        if (seq !== loadSeq.current) return;
        setToast(e?.message ?? "加载失败");
      } finally {
        if (seq === loadSeq.current) setLoading(false);
      }
    },
    [cancelEngine],
  );

  // 会话提交后的下一帧再起播：此时 queueRef / refs 已指向新章内容
  useEffect(() => {
    if (!session || !pendingAutoPlay.current) return;
    pendingAutoPlay.current = false;
    play();
  }, [session, play]);

  const goChapter = useCallback(
    async (to: number, autoPlay = true) => {
      const ses = refs.current.session;
      if (!ses) return;
      if (to < 0 || (ses.chapters.length && to >= ses.chapters.length)) return;
      if (autoPlay) holdAudioSession(); // 尽量在用户手势栈里抢会话
      const seq = ++loadSeq.current;
      try {
        const content = await api<{ title: string; content: string }>(`/api/books/${ses.bookId}/content/${to}`);
        if (seq !== loadSeq.current) return;
        cancelEngine();
        setSession({ ...ses, chapterIdx: to, title: content.title, content: content.content });
        setQi(0);
        qiRef.current = 0;
        setPlaying(autoPlay);
        pendingAutoPlay.current = autoPlay;
        if (!autoPlay) releaseAudioSession();
        api(`/api/books/${ses.bookId}/progress`, { method: "PUT", body: JSON.stringify({ chapterIdx: to, scrollPos: 0 }) }).catch(() => {});
      } catch (e: any) {
        setToast(e?.message ?? "章节加载失败");
      }
    },
    [cancelEngine],
  );
  goChapterRef.current = goChapter;

  const startFrom = useCallback(
    async (opts: { bookId: number; chapterIdx: number; startP?: number; startS?: number; maximize?: boolean }) => {
      const nextMode: PlayerMode = opts.maximize ? "max" : "min";
      const ses = refs.current.session;
      if (ses && ses.bookId === opts.bookId && ses.chapterIdx === opts.chapterIdx) {
        const target = flatIndex(ses.content, opts.startP, opts.startS);
        setMode(nextMode);
        setQi(target);
        qiRef.current = target;
        holdAudioSession();
        cancelEngine();
        setPlaying(true);
        speakAtRef.current(target, runRef.current);
        return;
      }
      holdAudioSession(); // 趁用户手势栈还有效先抢 iOS 音频会话，异步起播时才放行
      await loadSession(opts.bookId, opts.chapterIdx, {
        autoPlay: true,
        mode: nextMode,
        startP: opts.startP,
        startS: opts.startS,
      });
    },
    [cancelEngine, loadSession],
  );

  // 阅读器顶层时注册实时起点回调（点击时才读 DOM，拿到的是最新可视/选中句）
  const pageOriginRef = useRef<(() => PageOrigin | null) | null>(null);
  const setPageOrigin = useCallback((fn: (() => PageOrigin | null) | null) => {
    pageOriginRef.current = fn;
  }, []);
  // 悬浮框「从本页读」：有阅读器起点就从该句起播并最大化；不在阅读器则从当前句重播并最大化
  const readFromPage = useCallback(() => {
    const o = pageOriginRef.current?.();
    if (o && window.speechSynthesis) {
      holdAudioSession();
      void startFrom({ ...o, maximize: true });
    } else if (refs.current.session) {
      setMode("max");
      holdAudioSession();
      cancelEngine();
      setPlaying(true);
      speakAtRef.current(qiRef.current, runRef.current);
    }
  }, [cancelEngine, startFrom]);

  const openMax = useCallback(
    (opts?: { bookId?: number; chapterIdx?: number }) => {
      const ses = refs.current.session;
      if (ses) {
        setMode("max");
        return;
      }
      if (opts?.bookId != null) {
        void loadSession(opts.bookId, opts.chapterIdx ?? 0, { autoPlay: false, mode: "max" });
      }
    },
    [loadSession],
  );
  const minimize = useCallback(() => setMode("min"), []);
  const close = useCallback(() => {
    loadSeq.current += 1;
    pendingAutoPlay.current = false;
    cancelEngine();
    releaseAudioSession();
    setPlaying(false);
    setLoading(false);
    setMode("hidden");
    setSession(null);
    setQi(0);
    qiRef.current = 0;
    setSleepMode("off");
    setSleepUntil(null);
    setToast("");
  }, [cancelEngine]);

  // 拖动/点击进度条：定位到该句；正在播则立即从该句重新播放
  const jumpTo = useCallback(
    (target: number) => {
      const q = queueRef.current;
      const clamped = Math.max(0, Math.min(q.length ? q.length - 1 : 0, target));
      setQi(clamped);
      qiRef.current = clamped;
      if (refs.current.playing) {
        holdAudioSession();
        cancelEngine();
        speakAtRef.current(clamped, runRef.current);
      }
    },
    [cancelEngine],
  );
  const restartChapter = useCallback(() => {
    setQi(0);
    qiRef.current = 0;
    holdAudioSession();
    cancelEngine();
    setPlaying(true);
    speakAtRef.current(0, runRef.current);
  }, [cancelEngine]);

  const setSleep = useCallback((m: SleepMode) => {
    setSleepMode(m);
    setSleepUntil(typeof m === "number" && m > 0 ? Date.now() + m * 60_000 : null);
  }, []);
  const setRate = useCallback((rate: number) => setPrefs((p) => ({ ...p, rate })), []);
  const setVoice = useCallback((uri: string) => setPrefs((p) => ({ ...p, voiceURI: uri || undefined })), []);
  const toggle = useCallback(() => {
    if (refs.current.playing) pause();
    else play();
  }, [pause, play]);
  const isReading = useCallback((bookId: number, chapterIdx: number) => {
    const s = refs.current.session;
    return !!s && s.bookId === bookId && s.chapterIdx === chapterIdx;
  }, []);

  // 发音人列表异步加载；已保存的 voiceURI 不在当前系统里时回退系统默认
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener("voiceschanged", load);
    return () => synth.removeEventListener("voiceschanged", load);
  }, []);
  useEffect(() => {
    if (!zhVoices.length) return;
    if (prefs.voiceURI && !zhVoices.some((v) => v.voiceURI === prefs.voiceURI)) {
      setPrefs((p) => ({ ...p, voiceURI: undefined }));
    }
  }, [zhVoices, prefs.voiceURI]);
  useEffect(() => localStorage.setItem("reader-prefs", JSON.stringify(prefs)), [prefs]);
  // 朗读页数据持久化：会话/展示态/句进度/定时写入 localStorage，关闭会话时清除
  useEffect(() => {
    try {
      if (!session || mode === "hidden") {
        localStorage.removeItem(PLAYER_STATE_KEY);
        return;
      }
      localStorage.setItem(PLAYER_STATE_KEY, JSON.stringify({ mode, session, qi, sleepMode, sleepUntil }));
    } catch {
      try { localStorage.removeItem(PLAYER_STATE_KEY); } catch {}
    }
  }, [session, mode, qi, sleepMode, sleepUntil]);

  // 倒计时：到点只停朗读（不关页面、不隐藏悬浮球）
  useEffect(() => {
    if (!sleepUntil) {
      setSleepLeft(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((sleepUntil - Date.now()) / 1000));
      setSleepLeft(left);
      if (left <= 0) {
        setSleepMode("off");
        setSleepUntil(null);
        pause();
        setToast("定时已到，已停止朗读");
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [sleepUntil, pause]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => () => {
    cancelEngine();
    releaseAudioSession();
  }, [cancelEngine]);

  const curSent = queue[qi] ?? null;
  const value: PlayerCtx = {
    prefs,
    setPrefs,
    voices,
    zhVoices,
    dupNames,
    voiceTag,
    mode,
    loading,
    readerChrome,
    setReaderChrome,
    onReaderPage,
    setOnReaderPage,
    playing,
    session,
    spoken: curSent ? { p: curSent.p, s: curSent.s } : null,
    isReading,
    qi,
    queue,
    sleepMode,
    sleepLeft,
    toast,
    openMax,
    minimize,
    close,
    startFrom,
    setPageOrigin,
    readFromPage,
    toggle,
    jumpTo,
    restartChapter,
    goChapter,
    setSleep,
    setRate,
    setVoice,
  };
  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

const PICONS: Record<string, ReactNode> = {
  min: <path d="M4 14h16" />,
  x: (
    <>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </>
  ),
  play: <polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="6" y="4" width="4" height="16" fill="currentColor" stroke="none" />
      <rect x="14" y="4" width="4" height="16" fill="currentColor" stroke="none" />
    </>
  ),
  prev: (
    <>
      <polygon points="19 20 9 12 19 4 19 20" fill="currentColor" stroke="none" />
      <line x1="5" y1="19" x2="5" y2="5" />
    </>
  ),
  next: (
    <>
      <polygon points="5 4 15 12 5 20 5 4" fill="currentColor" stroke="none" />
      <line x1="19" y1="5" x2="19" y2="19" />
    </>
  ),
  list: (
    <>
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" />
      <line x1="3" y1="12" x2="3.01" y2="12" />
      <line x1="3" y1="18" x2="3.01" y2="18" />
    </>
  ),
  replay: (
    <>
      <polyline points="1 4 1 10 7 10" />
      <path d="M3.51 15a9 9 0 102.13-9.36L1 10" />
    </>
  ),
  listen: (
    <>
      <path d="M3 18v-6a9 9 0 0118 0v6" />
      <path d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z" />
    </>
  ),
};
const PIcon = ({ name, size = 20 }: { name: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {PICONS[name]}
  </svg>
);
const Spinner = ({ size = 20 }: { size?: number }) => (
  <span className="inline-block animate-spin rounded-full border-2 border-neutral-500 border-t-amber-500" style={{ width: size, height: size }} />
);

// 弹层关闭按钮同 Reader.SheetClose：touchend preventDefault 防点透到下方目录行
const OverlayClose = ({ onClose }: { onClose: () => void }) => {
  const start = useRef<{ x: number; y: number } | null>(null);
  return (
    <button
      onTouchStart={(e) => {
        const t = e.touches[0];
        start.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        const t = e.changedTouches[0];
        const s = start.current;
        start.current = null;
        if (!s || Math.abs(t.clientX - s.x) > 10 || Math.abs(t.clientY - s.y) > 10) return;
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="ml-auto px-2 text-lg opacity-60 hover:opacity-100"
    >
      ×
    </button>
  );
};

export function PlayerOverlay() {
  const p = usePlayer();
  const [showToc, setShowToc] = useState(false);
  const s = p.session;
  const maxQi = Math.max(0, p.queue.length - 1);
  const pct = p.queue.length ? Math.round((Math.min(p.qi, p.queue.length) / p.queue.length) * 100) : 0;
  const curText = p.queue[p.qi]?.text ?? "";
  const hasNext = !!s && (s.chapters.length === 0 || s.chapterIdx + 1 < s.chapters.length);
  const hasPrev = !!s && s.chapterIdx > 0;

  if (p.mode === "hidden") return null;

  // 左下角最小化悬浮框：封面（w-10 h-12 = calc(var(--spacing)*10/12)）独立显示在左、无背景框，
  // 与控制面板及「去朗读页」「从本页读」全部底边对齐（items-end）；右侧背景框只框播放/暂停与关闭，
  // 高度小于封面、左直角右圆角；不显示小说名与章节。
  // 点「朗读」时先立即出浮层：无会话数据时封面位显示静态占位、仅播放按钮转圈，请求回来再换真实控件。
  // 阅读器工具栏显示时抬高 bottom-20 让开底部章节进度条，隐藏时降到 bottom-8（减去进度条高度）。
  // 「去朗读页」「从本页读」只在章节阅读页显示（暂停朗读时也保留），非章节页隐藏。
  if (p.mode === "min" && (s || p.loading)) {
    return (
      <div className={`fixed left-3 z-[80] flex items-end gap-2 transition-[bottom] ${p.readerChrome ? "bottom-20" : "bottom-8"}`}>
        <div className="flex items-end">
          {s ? (
            <button onClick={() => p.openMax()} title="打开朗读页" className="flex flex-none">
              {s.cover ? (
                <img src={s.cover} alt="" className="h-12 w-10 flex-none rounded object-cover shadow-xl" />
              ) : (
                <div className="flex h-12 w-10 flex-none items-center justify-center rounded bg-neutral-700 text-base shadow-xl">📕</div>
              )}
            </button>
          ) : (
            <div className="flex h-12 w-10 flex-none items-center justify-center rounded bg-neutral-700 text-base shadow-xl">📕</div>
          )}
          <div className="-ml-0.5 flex items-center gap-1 rounded-l-none rounded-r-xl border border-l-0 border-neutral-700 bg-neutral-800/95 py-1 pl-2 pr-1.5 shadow-xl backdrop-blur">
            {s ? (
              <button
                onClick={p.toggle}
                title={p.playing ? "暂停" : "播放"}
                className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-amber-500 text-neutral-900 hover:bg-amber-400"
              >
                <PIcon name={p.playing ? "pause" : "play"} size={15} />
              </button>
            ) : (
              <div className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-amber-500/80 text-neutral-900">
                <Spinner size={14} />
              </div>
            )}
            <button
              onClick={p.close}
              title="关闭"
              className="flex h-7 w-7 flex-none items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-700 hover:text-neutral-100"
            >
              <PIcon name="x" size={14} />
            </button>
          </div>
        </div>
        {s && p.onReaderPage && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => p.openMax()}
              title="去朗读页"
              className="flex flex-none items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800/95 px-2 py-1.5 text-[11px] text-neutral-200 shadow-xl backdrop-blur hover:border-amber-500 hover:text-amber-400"
            >
              <PIcon name="listen" size={14} />
              <span>去朗读页</span>
            </button>
            <button
              onClick={p.readFromPage}
              title="从本页读"
              className="flex flex-none items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800/95 px-2 py-1.5 text-[11px] text-neutral-200 shadow-xl backdrop-blur hover:border-amber-500 hover:text-amber-400"
            >
              <PIcon name="play" size={13} />
              <span>从本页读</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // 最大化朗读页：顶部章节名/小说名 + 最小化，中部封面与当前句，底部进度/主控制/设置
  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-neutral-900 text-neutral-100">
      <div className="flex flex-none items-center gap-3 border-b border-neutral-800 px-4 py-3">
        {s?.cover ? (
          <img src={s.cover} alt="" className="h-12 w-9 flex-none rounded object-cover" />
        ) : (
          <div className="flex h-12 w-9 flex-none items-center justify-center rounded bg-neutral-800 text-lg">📕</div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{s?.title || (p.loading ? "加载中…" : "未在朗读")}</div>
          <div className="truncate text-xs text-neutral-400">{s?.name || (p.loading ? "正在准备朗读内容" : "点阅读器「朗读」开始，或用左下角悬浮框控制")}</div>
        </div>
        <button onClick={p.minimize} title="最小化" className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100">
          <PIcon name="min" size={20} />
        </button>
        <button onClick={p.close} title="关闭" className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100">
          <PIcon name="x" size={19} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-y-auto px-6 py-4">
        {p.loading && !s ? (
          <div className="flex h-44 w-32 flex-none flex-col items-center justify-center gap-3 rounded-xl bg-neutral-800 text-5xl shadow-2xl">
            <span>📕</span>
            <span className="text-sm text-neutral-400">加载中…</span>
          </div>
        ) : s?.cover ? (
          <img src={s.cover} alt="" className="h-44 w-32 flex-none rounded-xl object-cover shadow-2xl" />
        ) : (
          <div className="flex h-44 w-32 flex-none items-center justify-center rounded-xl bg-neutral-800 text-5xl shadow-2xl">📕</div>
        )}
        <div className="w-full max-w-lg text-center">
          <div className="line-clamp-4 text-base leading-7 text-neutral-200">
            {curText || (s ? "点播放开始朗读" : p.loading ? "正在准备朗读内容" : "还没有播放内容")}
          </div>
          {s && (
            <div className="mt-2 text-xs text-neutral-500">
              第 {Math.min(p.qi + 1, p.queue.length)}/{p.queue.length} 句 · {pct}%
            </div>
          )}
        </div>
        {p.toast && <div className="rounded-lg bg-neutral-700 px-4 py-2 text-sm text-amber-300">{p.toast}</div>}
      </div>

      <div className="flex-none space-y-3 border-t border-neutral-800 px-4 pb-5 pt-3">
        {/* 设置行（在进度上方）：定时 / 语速 / 音色；音色独占一行，完整显示当前选中的名称。
            与阅读器设置同源持久化；select 16px 防 iOS 聚焦缩放 */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-400">
          <label className="flex items-center gap-1.5">
            <span>定时</span>
            <select
              value={String(p.sleepMode)}
              onChange={(e) => {
                const v = e.target.value;
                p.setSleep(v === "off" || v === "chapter" ? v : Number(v));
              }}
              className="rounded bg-neutral-800 px-2 py-1 text-base text-neutral-200 outline-none"
            >
              <option value="off">关闭</option>
              <option value="15">15 分钟</option>
              <option value="30">30 分钟</option>
              <option value="45">45 分钟</option>
              <option value="60">60 分钟</option>
              <option value="chapter">本章结束</option>
            </select>
            {p.sleepLeft > 0 && <span className="text-amber-400">{fmtSec(p.sleepLeft)}</span>}
          </label>
          <label className="flex items-center gap-1.5">
            <span>语速</span>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.1}
              value={p.prefs.rate ?? 1}
              onChange={(e) => p.setRate(Number(e.target.value))}
              className="w-20 accent-amber-500"
            />
            <span className="w-8 text-neutral-300">{(p.prefs.rate ?? 1).toFixed(1)}x</span>
          </label>
          <label className="flex min-w-0 basis-full items-center gap-1.5">
            <span className="flex-none">音色</span>
            <select
              value={p.prefs.voiceURI ?? ""}
              onChange={(e) => p.setVoice(e.target.value)}
              className="min-w-0 flex-1 rounded bg-neutral-800 px-2 py-1 text-base text-neutral-200 outline-none"
            >
              <option value="">系统默认</option>
              {p.zhVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name}
                  {p.dupNames.has(v.name) ? `（${p.voiceTag(v)}）` : ""}（{v.lang}）{v.localService ? "" : " · 在线"}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* 进度：句级滑块（拖动即定位并从该句重新播放）+ 重播本章 */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>进度 {pct}%</span>
            <button
              onClick={p.restartChapter}
              disabled={!s}
              className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-neutral-800 hover:text-amber-400 disabled:opacity-40"
            >
              <PIcon name="replay" size={13} /> 重播本章
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={maxQi}
            value={Math.min(p.qi, maxQi)}
            onChange={(e) => p.jumpTo(Number(e.target.value))}
            disabled={!s || !maxQi}
            className="w-full accent-amber-500"
            aria-label="朗读进度"
          />
        </div>

        {/* 主控制：上一章 / 播放暂停 / 下一章 / 目录 */}
        <div className="flex items-center justify-center gap-5">
          <button
            onClick={() => s && p.goChapter(s.chapterIdx - 1, p.playing)}
            disabled={!hasPrev}
            className="flex flex-col items-center gap-0.5 text-xs text-neutral-300 hover:text-amber-400 disabled:opacity-30"
          >
            <PIcon name="prev" size={22} />
            上一章
          </button>
          <button
            onClick={p.toggle}
            disabled={!s}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-500 text-neutral-900 hover:bg-amber-400 disabled:opacity-40"
            title={p.loading && !s ? "加载中" : p.playing ? "暂停" : "播放"}
          >
            {p.loading && !s ? <Spinner size={22} /> : <PIcon name={p.playing ? "pause" : "play"} size={24} />}
          </button>
          <button
            onClick={() => s && p.goChapter(s.chapterIdx + 1, p.playing)}
            disabled={!hasNext}
            className="flex flex-col items-center gap-0.5 text-xs text-neutral-300 hover:text-amber-400 disabled:opacity-30"
          >
            <PIcon name="next" size={22} />
            下一章
          </button>
          <button
            onClick={() => setShowToc(true)}
            disabled={!s}
            className="flex flex-col items-center gap-0.5 text-xs text-neutral-300 hover:text-amber-400 disabled:opacity-30"
          >
            <PIcon name="list" size={22} />
            目录
          </button>
        </div>
      </div>

      {/* 目录弹层：点击章节即切章并从第一段开始朗读 */}
      {showToc && s && (
        <div className="absolute inset-0 z-10 flex flex-col bg-neutral-900" onClick={() => setShowToc(false)}>
          <div className="flex flex-none items-center border-b border-neutral-800 px-4 py-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold">目录 · {s.name}（共 {s.chapters.length} 章）</h3>
            <OverlayClose onClose={() => setShowToc(false)} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            {s.chapters.map((c) => (
              <button
                key={c.idx}
                onClick={() => {
                  setShowToc(false);
                  void p.goChapter(c.idx, true);
                }}
                className={`block w-full truncate px-4 py-2.5 text-left text-sm ${
                  c.idx === s.chapterIdx ? "text-amber-400" : "text-neutral-300 hover:bg-neutral-800"
                }`}
              >
                {c.title}
              </button>
            ))}
            {!s.chapters.length && <div className="p-6 text-center text-sm text-neutral-500">目录加载中…</div>}
          </div>
        </div>
      )}
    </div>
  );
}
