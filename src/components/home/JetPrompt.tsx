import { useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "./jet.module.css";

/*
 * The effect from jet's own landing page (jetcli.com), made to fit a row.
 * Claude says it's done, but the two words jet checks show what it really did:
 * "fast" loads like an 8 MB photo, and "private" is full of strangers. Sending
 * it back fixes both.
 */

/** Where each one ends up, in ems from the word's top left, and comes from. */
const STRANGERS = [
  { name: "your ex", color: "#ff7ac6", x: -0.15, y: 0.55, from: [-60, 40] },
  { name: "Googlebot", color: "#60a5fa", x: 1.3, y: -0.06, from: [50, -50] },
  { name: "guy from Reddit", color: "#ff8a3d", x: 1.75, y: 0.76, from: [40, 60] },
  { name: "your landlord", color: "#b79bff", x: 3.1, y: 0.16, from: [50, 10] },
  { name: "some recruiter", color: "#3ddc97", x: 0.5, y: 0.9, from: [-40, 70] },
  { name: "Greg", color: "#ffd23f", x: 4.1, y: 0.66, from: [50, 40] },
];

export default function JetPrompt({ open }: { open: boolean }) {
  const [fixed, setFixed] = useState(false);

  return (
    <div className={styles.stage} data-fixed={fixed}>
      <p className={styles.prompt}>
        <span>add profile photos. </span>
        <span>
          make them load <Fast loading={open && !fixed} />{" "}
        </span>
        <span>
          and keep them{" "}
          <span className={styles.private}>
            private
            <span className={styles.bar} aria-hidden="true" />
            <span aria-hidden="true">
              {STRANGERS.map((s, i) => (
                <span
                  key={s.name}
                  className={styles.stranger}
                  data-here={open && !fixed}
                  style={
                    {
                      left: `${s.x}em`,
                      top: `${s.y}em`,
                      color: s.color,
                      "--fx": `${s.from[0]}vw`,
                      "--fy": `${s.from[1]}vh`,
                      "--i": i,
                    } as CSSProperties
                  }
                >
                  <span className={styles.wander}>
                    <svg viewBox="0 0 22 24" fill="currentColor">
                      <path
                        d="M2 1.5 20 11l-8 2.2L7.6 21z"
                        stroke="#0b0c0e"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <b>{s.name}</b>
                  </span>
                </span>
              ))}
            </span>
          </span>
        </span>
      </p>

      <div className="mt-10 flex flex-col items-start justify-between gap-6 text-lg leading-snug sm:flex-row sm:items-end">
        <div aria-live="polite">
          <p className="font-semibold">
            {fixed
              ? "Claude: “You’re right. Fixed both.”"
              : "Claude: “Done! Photos are optimized and stored securely.”"}
          </p>
          <p className={fixed ? "text-[#4ade80]" : "text-[#f87171]"}>
            {fixed
              ? "jet checked again. Now they are."
              : "jet checked. They’re not."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFixed(!fixed)}
          className="shrink-0 cursor-pointer bg-mark px-4 py-2.5 text-base font-bold text-mark-ink hover:bg-[#60a5fa]"
        >
          {fixed ? "Break it again" : "Send it back"}
        </button>
      </div>
    </div>
  );
}

/** "fast", arriving the way a huge photo does: blocky, and never finished. */
function Fast({ loading }: { loading: boolean }) {
  const word = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = word.current;
    const out = canvas.current;
    const ctx = out?.getContext("2d");
    if (!loading || !el || !out || !ctx) return;

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const text = document.createElement("canvas");
    const small = document.createElement("canvas");
    let loaded = still ? 0.6 : 0;
    let timer: ReturnType<typeof setTimeout>;

    const pass = (rows: number, shown: number) => {
      const block = out.height / rows;
      const height = Math.floor(shown * rows) * block;
      if (!height) return;
      small.width = Math.ceil(out.width / block);
      small.height = rows;
      small.getContext("2d")?.drawImage(text, 0, 0, small.width, small.height);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, out.width, height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, out.width, height);
      ctx.clip();
      ctx.drawImage(small, 0, 0, small.width * block, out.height);
      ctx.restore();
    };

    // Two passes, like a progressive JPEG: very coarse, then a bit less.
    const draw = () => {
      ctx.clearRect(0, 0, out.width, out.height);
      pass(9, Math.min(1, loaded / 0.45));
      pass(24, Math.max(0, (loaded - 0.45) / 0.55));
      if (size.current)
        size.current.textContent = `${(loaded * 8).toFixed(1)} of 8 MB`;
    };

    const measure = () => {
      const css = getComputedStyle(el);
      for (const c of [out, text]) {
        c.width = Math.ceil(el.offsetWidth * devicePixelRatio);
        c.height = Math.ceil(el.offsetHeight * devicePixelRatio);
      }
      const t = text.getContext("2d");
      if (!t || !out.width) return;
      t.scale(devicePixelRatio, devicePixelRatio);
      t.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      t.letterSpacing = css.letterSpacing;
      t.fillStyle = "#e6e7e9";
      const m = t.measureText("fast");
      t.fillText(
        "fast",
        0,
        (el.offsetHeight + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2,
      );
      draw();
    };

    const creep = () => {
      loaded += (0.86 - loaded) * (0.03 + Math.random() * 0.09);
      draw();
      timer = setTimeout(creep, 180 + Math.random() * 620);
    };

    measure();
    // Again once the typeface is in, or the window changes size.
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    document.fonts.ready.then(measure);
    if (!still) creep();
    return () => {
      clearTimeout(timer);
      resized.disconnect();
    };
  }, [loading]);

  return (
    <span ref={word} className={styles.fast}>
      <span className={styles.word}>fast</span>
      <canvas ref={canvas} aria-hidden="true" />
      <span ref={size} className={styles.size} aria-hidden="true" />
    </span>
  );
}
