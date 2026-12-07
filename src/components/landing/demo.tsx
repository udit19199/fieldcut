"use client";

import type { CSSProperties, ReactNode, RefObject } from "react";
import { useEffect, useRef, useState } from "react";

import { IntentLink } from "@/components/shell/intent-link";

import { button, chip } from "../ui";
import styles from "./landing.module.css";
import { startParticles } from "./particles";
import { Scene } from "./scene";

const PROMPT = "A small boat crossing a calm sea at night";
const EDIT = "Bigger moon, and add some birds";
const CHIPS = ["PixVerse V6", "5s", "16:9", "720p"];
const TAKES = [0, 1, 2] as const;
const PICKED = 1;
const PAGES = ["explore", "create", "edit", "library"];
const INTRO_SCREENS = 1.8;
const SMOOTHING_MS = 90;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, p: number) => from + (to - from) * p;
const seg = (p: number, from: number, to: number) => clamp((p - from) / (to - from));
const smooth = (value: number) => value * value * (3 - 2 * value);
const ease = (value: number) => 1 - (1 - value) ** 3;
const typing = (text: string, p: number, from: number, to: number) =>
  text.slice(0, Math.round(seg(p, from, to) * text.length));

type Box = { left: number; top: number; width: number; height: number };

function layoutBox(element: HTMLElement, ancestor: HTMLElement): Box {
  let left = element.offsetLeft;
  let top = element.offsetTop;
  let parent = element.offsetParent;
  while (parent instanceof HTMLElement && parent !== ancestor) {
    left += parent.offsetLeft;
    top += parent.offsetTop;
    parent = parent.offsetParent;
  }
  return { left, top, width: element.offsetWidth, height: element.offsetHeight };
}

function useFlight(
  body: RefObject<HTMLDivElement | null>,
  from: RefObject<HTMLDivElement | null>,
  to: RefObject<HTMLDivElement | null>,
) {
  const [boxes, setBoxes] = useState<{ from: Box; to: Box } | null>(null);
  useEffect(() => {
    const host = body.current;
    if (!host) {
      return;
    }
    const measure = () => {
      if (!from.current || !to.current) {
        return;
      }
      setBoxes({ from: layoutBox(from.current, host), to: layoutBox(to.current, host) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [body, from, to]);
  return boxes;
}

function svgUrl(art: SVGSVGElement) {
  const copy = art.cloneNode(true);
  if (!(copy instanceof SVGSVGElement)) {
    return "";
  }
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", "800");
  copy.setAttribute("height", "450");
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
}

function useScrollProgress(introScreens: number) {
  const ref = useRef<HTMLDivElement>(null);
  const lead = useRef(0);
  const [progress, setProgress] = useState({ intro: 0, p: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = { intro: 0, p: 0 };
    let shown: typeof target | null = null;
    let frame = 0;
    let last = 0;
    const step = (now: number) => {
      const follow = still || !shown ? 1 : 1 - Math.exp(-Math.min(now - last, 40) / SMOOTHING_MS);
      last = now;
      const from = shown ?? target;
      const next = {
        intro: from.intro + (target.intro - from.intro) * follow,
        p: from.p + (target.p - from.p) * follow,
      };
      const settled = Math.abs(target.intro - next.intro) < 0.0005 && Math.abs(target.p - next.p) < 0.0005;
      shown = settled ? { ...target } : next;
      lead.current = shown.intro;
      setProgress(shown);
      frame = settled ? 0 : requestAnimationFrame(step);
    };
    const measure = () => {
      const box = element.getBoundingClientRect();
      const span = innerHeight * introScreens;
      target.intro = span ? clamp(-box.top / span) : 1;
      target.p = clamp((-box.top - span) / (box.height - innerHeight - span));
      if (frame) {
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(step);
    };
    measure();
    addEventListener("scroll", measure, { passive: true });
    addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", measure);
      removeEventListener("resize", measure);
    };
  }, [introScreens]);
  return { ref, lead, ...progress };
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

function useParticles() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const below = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(true);
  const reduced = useReducedMotion();
  const scroll = useScrollProgress(enabled ? INTRO_SCREENS : 0);
  const { lead } = scroll;
  useEffect(() => {
    const art = picture.current?.querySelector<SVGSVGElement>("[data-poster] svg");
    if (!canvas.current || !picture.current || !below.current || !art) {
      return;
    }
    if (reduced || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setEnabled(false);
      return;
    }
    const controller = new AbortController();
    const fail = (error: unknown) => {
      if (controller.signal.aborted) {
        return;
      }
      console.warn(error);
      controller.abort();
      setEnabled(false);
    };
    startParticles({
      canvas: canvas.current,
      picture: picture.current,
      below: below.current,
      art: svgUrl(art),
      progress: () => lead.current,
      signal: controller.signal,
      onFail: fail,
    }).catch(fail);
    return () => controller.abort();
  }, [lead, reduced]);
  return { canvas, picture, below, enabled, reduced, ...scroll };
}

function Send({ ready }: { ready: boolean }) {
  return (
    <span className={styles.send} data-ready={ready ? "" : undefined}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M8 13V3M3.5 7.5 8 3l4.5 4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function Demo({ nav, hero }: { nav: ReactNode; hero: ReactNode }) {
  const { ref, canvas, picture, below, enabled, reduced, intro, p } = useParticles();
  const body = useRef<HTMLDivElement>(null);
  const pickedTake = useRef<HTMLDivElement>(null);
  const editShot = useRef<HTMLDivElement>(null);
  const boxes = useFlight(body, pickedTake, editShot);
  const lowered = { "--lowered": enabled ? 1 - smooth(seg(intro, 0, 0.8)) : 0 } as CSSProperties;
  const gone = seg(intro, 0.15, 0.5);
  const prompt = p < 0.19 ? typing(PROMPT, p, 0.04, 0.16) : "";
  const pressed = p > 0.165 && p < 0.19;
  const reach = ease(seg(p, 0.44, 0.5));
  const picked = p > 0.5;
  const toEdit = smooth(seg(p, 0.56, 0.64));
  const asked = p >= 0.66 && p < 0.78 ? typing(EDIT, p, 0.66, 0.76) : "";
  const sent = p >= 0.78;
  const edit = Number(ease(seg(p, 0.8, 0.88)).toFixed(2));
  const done = p >= 0.92;
  const page = toEdit > 0.5 ? "edit" : "create";
  const flight =
    boxes && !reduced && toEdit > 0 && toEdit < 1
      ? {
          left: mix(boxes.from.left, boxes.to.left, toEdit),
          top: mix(boxes.from.top, boxes.to.top, toEdit),
          width: mix(boxes.from.width, boxes.to.width, toEdit),
          height: mix(boxes.from.height, boxes.to.height, toEdit),
        }
      : null;
  const scaleX = boxes && flight ? flight.width / boxes.from.width : 1;
  const scaleY = boxes && flight ? flight.height / boxes.from.height : 1;
  const selected = 1 - seg(p, 0.56, 0.6);
  const inputOpacity = seg(p, 0.62, 0.68);
  const flightStyle =
    boxes && flight
      ? {
          left: boxes.from.left,
          top: boxes.from.top,
          width: boxes.from.width,
          height: boxes.from.height,
          borderRadius: 8 / scaleX,
          boxShadow: `inset 0 0 0 ${1 / scaleX}px rgb(255 255 255 / 0.1)`,
          outline: `${2 / scaleX}px solid rgb(255 255 255 / ${selected})`,
          outlineOffset: `${2 / scaleX}px`,
          transform: `translate(${flight.left - boxes.from.left}px, ${flight.top - boxes.from.top}px) scale(${scaleX}, ${scaleY})`,
        }
      : null;

  return (
    <div ref={ref} className={enabled ? `${styles.track} ${styles.withIntro}` : styles.track}>
      <div className={styles.pin}>
        {enabled && (
          <canvas
            ref={canvas}
            className={styles.particles}
            style={{ opacity: 1 - seg(intro, 0.88, 0.98), visibility: intro >= 0.98 ? "hidden" : undefined }}
          />
        )}
        <div ref={below} className={enabled ? styles.stage : `${styles.stage} ${styles.still}`}>
          <div
            className={styles.lead}
            style={
              enabled
                ? {
                    opacity: 1 - gone,
                    transform: reduced ? undefined : `translateY(${-24 * gone}px)`,
                    visibility: gone === 1 ? "hidden" : undefined,
                  }
                : undefined
            }
          >
            {nav}
            {hero}
          </div>
          <div className={styles.show} style={lowered}>
            <div ref={picture} className={styles.window}>
              <div className={styles.bar} aria-hidden="true">
                <span>Fieldcut</span>
                <span className={styles.pages}>
                  {PAGES.map((name) => (
                    <span key={name} data-current={name === page ? "" : undefined}>
                      {name}
                    </span>
                  ))}
                </span>
              </div>
              <div ref={body} className={styles.body}>
                <div
                  className={styles.screen}
                  aria-hidden="true"
                  style={{
                    opacity: (1 - toEdit) ** 2.2,
                    transform: reduced ? undefined : `scale(${1 + 0.04 * toEdit})`,
                    transformOrigin: "44% 48%",
                  }}
                >
                  <div className={styles.feed}>
                    {TAKES.map((take) => {
                      const shown = ease(seg(p, 0.19 + take * 0.025, 0.23 + take * 0.025));
                      const ready = seg(p, 0.32 + take * 0.03, 0.37 + take * 0.03);
                      return (
                        <div
                          key={take}
                          ref={take === PICKED ? pickedTake : undefined}
                          className={`${styles.take} ${picked && take === PICKED ? styles.picked : ""}`}
                          style={{
                            opacity: shown * (!reduced && take === PICKED ? 1 - seg(p, 0.56, 0.59) : 1),
                            transform: reduced
                              ? undefined
                              : `translateY(${(1 - shown) * 8}px) scale(${0.97 + 0.03 * shown})`,
                          }}
                        >
                          <div className={`pending ${styles.fill}`} style={{ opacity: 1 - ready }} />
                          <div className={styles.fill} style={{ opacity: ready }}>
                            <Scene take={take} />
                          </div>
                        </div>
                      );
                    })}
                    <div
                      className={styles.pointer}
                      style={{
                        opacity: reduced ? 0 : seg(p, 0.42, 0.44) * (1 - seg(p, 0.54, 0.56)),
                        transform: reduced
                          ? undefined
                          : `translate(${70 - 20 * reach}%, ${110 - 60 * reach}%)`,
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 2l16 9-7 2-4 7z" fill="#fff" stroke="#000" strokeWidth="1.5" />
                      </svg>
                    </div>
                  </div>
                  <div className={`glass ${styles.composer}`} style={{ opacity: 1 - seg(p, 0.56, 0.59) }}>
                    <span className={styles.prompt}>
                      {prompt ? (
                        <span>
                          {prompt}
                          <i />
                        </span>
                      ) : (
                        <span className={styles.placeholder}>Describe the shot…</span>
                      )}
                    </span>
                    <span className={styles.controls}>
                      {CHIPS.map((label) => (
                        <span key={label} className={chip(false)}>
                          {label}
                        </span>
                      ))}
                      <span
                        className={`${button("primary", "sm")} ${styles.generate}`}
                        data-pressed={pressed ? "" : undefined}
                      >
                        Generate
                      </span>
                    </span>
                  </div>
                </div>
                <div
                  className={styles.screen}
                  style={{
                    opacity: toEdit ** 1.5,
                    transform: reduced ? undefined : `scale(${1.04 - 0.04 * toEdit})`,
                    transformOrigin: "44% 48%",
                    visibility: toEdit === 0 ? "hidden" : undefined,
                  }}
                >
                  <div className={styles.edit}>
                    <div className={styles.monitor}>
                      <div
                        ref={editShot}
                        className={styles.shot}
                        style={{ opacity: reduced ? 1 : seg(p, 0.635, 0.64) }}
                      >
                        <Scene take={PICKED} edit={edit} />
                        <div
                          className={styles.region}
                          style={{ opacity: seg(p, 0.78, 0.8) * (1 - seg(p, 0.9, 0.93)) }}
                        />
                      </div>
                    </div>
                    <div className={styles.chat}>
                      <p
                        className={`${styles.mine} ${sent ? "" : styles.unsent}`}
                        aria-hidden={sent ? undefined : true}
                      >
                        {EDIT}
                      </p>
                      <IntentLink
                        href="/create"
                        aria-label="Start creating"
                        className={styles.input}
                        data-done={done ? "" : undefined}
                        inert={inputOpacity !== 1}
                        style={{ opacity: inputOpacity }}
                      >
                        <span aria-hidden="true" className={styles.prompt}>
                          {asked ? (
                            <span>
                              {asked}
                              <i />
                            </span>
                          ) : (
                            <span className={styles.placeholder}>
                              {done ? "Describe yours" : "Ask for a change"}
                            </span>
                          )}
                        </span>
                        <Send ready={asked !== "" || done} />
                      </IntentLink>
                    </div>
                  </div>
                </div>
                {flightStyle && (
                  <div className={styles.flight} style={flightStyle}>
                    <Scene take={PICKED} />
                  </div>
                )}
              </div>
              <div
                data-poster
                className={styles.poster}
                style={{ opacity: enabled ? seg(intro, 0.84, 0.93) * (1 - seg(p, 0.004, 0.04)) : 0 }}
              >
                <Scene take={PICKED} edit={1} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
