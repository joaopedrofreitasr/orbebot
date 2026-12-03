"use client";

import "katex/dist/katex.min.css";
import "./whiteboard.css";

import katex from "katex";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import {
  DURATIONS,
  figureDuration,
  writeDuration,
  type BoardState,
  type FigureItem,
  type LineItem,
  type PlotItem,
  type TriangleItem,
} from "./engine";
import { type ElementGeo, figureGeometry, pointsToPath, spreadLabels } from "./figures";
import { PLOT_SIZE, plotGeometry, TRIANGLE_SIZE, triangleGeometry } from "./geometry";

const t = messages.whiteboard;

type BoardProps = {
  state: BoardState;
  /** Velocidade atual (as animações duram tempo/velocidade). */
  rate: number;
  /** Lousa sumindo antes de um "clear". */
  fading?: boolean;
  /** Sem transições (ao pular de passo). */
  instant?: boolean;
  reducedMotion?: boolean;
  className?: string;
};

/** Duração em segundos para usar numa variável CSS. */
function dur(ms: number, rate: number): string {
  return `${(ms / Math.max(0.25, rate) / 1000).toFixed(3)}s`;
}

function cssVars(vars: Record<string, string>): CSSProperties {
  return vars as CSSProperties;
}

/**
 * Renderização da lousa. Só desenha o estado: itens com `animated: true`
 * nasceram durante a explicação e animam ao montar; os demais aparecem prontos.
 */
export function Board({ state, rate, fading, instant, reducedMotion, className }: BoardProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentKey = useMemo(
    () =>
      state.items
        .map(
          (i) =>
            `${i.id}:${i.kind === "line" ? i.notes.length : i.kind === "plot" ? i.points.length : ""}`,
        )
        .join(","),
    [state.items],
  );

  // Rolagem automática: o que acabou de ser escrito fica sempre à vista.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof el.scrollTo !== "function") return;
    el.scrollTo({ top: el.scrollHeight, behavior: instant || reducedMotion ? "auto" : "smooth" });
  }, [contentKey, instant, reducedMotion]);

  return (
    <section
      aria-label={t.boardLabel}
      className={cn(
        "wb relative overflow-hidden rounded-card border border-border bg-board",
        "shadow-[0_18px_40px_#00000055,inset_0_0_0_6px_#ffffff05]",
        instant && "wb-instant",
        className,
      )}
    >
      <div
        ref={scrollRef}
        className={cn("absolute inset-0 overflow-y-auto px-5 py-5 sm:px-7", fading && "wb-fading")}
        style={cssVars({ "--wb-dur": dur(DURATIONS.clear, rate) })}
      >
        {state.items.map((item) => {
          switch (item.kind) {
            case "line":
              return <Line key={item.id} item={item} rate={rate} />;
            case "plot":
              return <Plot key={item.id} item={item} rate={rate} />;
            case "triangle":
              return <Triangle key={item.id} item={item} rate={rate} />;
            case "figure":
              return <Figure key={item.id} item={item} rate={rate} />;
          }
        })}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------- */

function renderTex(tex: string): string {
  // "{}" nas pontas: um "+" ou "=" no começo/fim de um pedaço mantém o
  // espaçamento de operador (cada pedaço é renderizado separado).
  return katex.renderToString(`{}${tex}{}`, {
    throwOnError: false,
    strict: false,
    displayMode: false,
    output: "htmlAndMathml",
  });
}

function Line({ item, rate }: { item: LineItem; rate: number }) {
  const latex = useMemo(
    () => item.segments.map((s) => (s.mark === null ? s.text : `[[${s.text}]]`)).join(""),
    [item.segments],
  );
  const html = useMemo(() => item.segments.map((s) => renderTex(s.text)), [item.segments]);
  // A duração da escrita fica fixa desde o nascimento da linha.
  const [writeMs] = useState(() => writeDuration(latex) / Math.max(0.25, rate));

  return (
    <div className={cn("wb-line", item.emphasis && "wb-emph")}>
      <div
        className={cn("wb-eq", item.animated && "wb-reveal")}
        style={cssVars({ "--wb-dur": `${(writeMs / 1000).toFixed(3)}s` })}
      >
        {item.segments.map((seg, i) => {
          const mark = item.marks[i];
          return (
            <span
              key={i}
              className={cn(
                "wb-piece",
                seg.mark !== null && "wb-mark",
                mark?.color && `wb-hl wb-hl-${mark.color}`,
                mark?.struck && "wb-struck",
              )}
              data-mark={seg.mark ?? undefined}
              dangerouslySetInnerHTML={{ __html: html[i] ?? "" }}
            />
          );
        })}
        {item.animated && <span aria-hidden="true" className="wb-pen wb-pen-line" />}
      </div>
      {item.notes.length > 0 && (
        <div className="wb-notes">
          {item.notes.map((note) => (
            <div
              key={note.id}
              className={cn("wb-note", note.animated && "wb-anim")}
              style={cssVars({ "--wb-dur": dur(700, rate) })}
            >
              <svg viewBox="0 0 30 24" aria-hidden="true">
                <path
                  d="M28 12H8M13 5l-7 7 7 7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{note.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------- */

/** Ponto brilhante que acompanha a curva enquanto ela é desenhada. */
function PathPen({ pathRef, ms }: { pathRef: React.RefObject<SVGPathElement | null>; ms: number }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const path = pathRef.current;
    if (!path || typeof path.getTotalLength !== "function") return;
    let total = 0;
    try {
      total = path.getTotalLength();
    } catch {
      return;
    }
    if (!total) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const q = path.getPointAtLength(total * p);
      setPos(p < 1 ? { x: q.x, y: q.y } : null);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [pathRef, ms]);

  if (!pos) return null;
  return (
    <g aria-hidden="true" className="wb-svg-pen">
      <circle cx={pos.x} cy={pos.y} r={11} fill="var(--wb-amber)" opacity={0.28} />
      <circle cx={pos.x} cy={pos.y} r={5} fill="#fff7d8" />
    </g>
  );
}

function Plot({ item, rate }: { item: PlotItem; rate: number }) {
  const geo = useMemo(() => plotGeometry(item.fn, item.bounds), [item.fn, item.bounds]);
  const pathRef = useRef<SVGPathElement>(null);
  const [drawMs] = useState(() => DURATIONS.plot / Math.max(0.25, rate));
  const { width: W, height: H } = PLOT_SIZE;

  return (
    <div className="wb-block max-w-[560px]">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.plotAlt(item.fn)}>
        {geo.grid.map((l, i) => (
          <line key={`g${i}`} {...l} stroke="#ffffff14" />
        ))}
        {geo.axes.map((l, i) => (
          <line key={`a${i}`} {...l} stroke="#f4f4f599" strokeWidth={2} />
        ))}
        {geo.ticks.map((tk, i) => (
          <text key={`t${i}`} x={tk.x} y={tk.y} textAnchor={tk.anchor} className="wb-tick">
            {tk.text}
          </text>
        ))}
        {geo.path && (
          <path
            ref={pathRef}
            d={geo.path}
            pathLength={item.animated ? 1 : undefined}
            fill="none"
            stroke="var(--wb-amber)"
            strokeWidth={3.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn(item.animated && "wb-draw")}
            style={cssVars({
              "--wb-dur": `${(drawMs / 1000).toFixed(3)}s`,
              animationTimingFunction: "linear",
            })}
          />
        )}
        {item.animated && geo.path && <PathPen pathRef={pathRef} ms={drawMs} />}
        {item.points.map((p) => {
          const cx = geo.sx(p.x);
          const cy = geo.sy(p.y);
          return (
            <g
              key={p.id}
              className={cn(p.animated && "wb-fade-in")}
              style={cssVars({ "--wb-dur": dur(400, rate) })}
            >
              <circle
                cx={cx}
                cy={cy}
                r={7}
                fill="var(--wb-mint)"
                stroke="var(--board)"
                strokeWidth={2}
              />
              <text
                x={cx + (p.x >= 0 ? 12 : -12)}
                y={cy + (p.y <= 0 ? 26 : -12)}
                textAnchor={p.x >= 0 ? "start" : "end"}
              >
                {p.text}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------------- */

function Triangle({ item, rate }: { item: TriangleItem; rate: number }) {
  const g = useMemo(() => triangleGeometry(item.a, item.b), [item.a, item.b]);
  const { width: W, height: H } = TRIANGLE_SIZE;
  const edges = [
    { d: `M${g.A.x} ${g.A.y} L${g.B.x} ${g.B.y}`, stroke: "var(--wb-chalk)" },
    { d: `M${g.A.x} ${g.A.y} L${g.C.x} ${g.C.y}`, stroke: "var(--wb-chalk)" },
    { d: `M${g.B.x} ${g.B.y} L${g.C.x} ${g.C.y}`, stroke: "var(--wb-amber)" },
  ];
  const labelStyle = cssVars({ "--wb-dur": dur(500, rate), "--wb-delay": dur(2300, rate) });

  return (
    <div className="wb-block max-w-[360px]">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t.triangleAlt(item.labels.a, item.labels.b, item.labels.c)}
      >
        {edges.map((e, i) => (
          <path
            key={i}
            d={e.d}
            pathLength={item.animated ? 1 : undefined}
            fill="none"
            stroke={e.stroke}
            strokeWidth={4}
            strokeLinecap="round"
            className={cn(item.animated && "wb-draw")}
            style={cssVars({ "--wb-dur": dur(700, rate), "--wb-delay": dur(i * 650, rate) })}
          />
        ))}
        <path d={g.rightAngle} fill="none" stroke="var(--muted)" strokeWidth={2.5} />
        {(["b", "a", "c"] as const).map((k) => (
          <text
            key={k}
            x={g.labelPos[k].x}
            y={g.labelPos[k].y}
            textAnchor={k === "b" ? "middle" : k === "a" ? "end" : "start"}
            className={cn(
              "wb-label",
              item.animated && "wb-fade-in",
              item.changed[k] && "wb-label-changed",
            )}
            style={{ ...labelStyle, fill: k === "c" ? "var(--wb-amber)" : undefined }}
          >
            {item.labels[k]}
          </text>
        ))}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------------- */

const COLOR_VAR = { amber: "var(--wb-amber)", coral: "var(--wb-coral)", mint: "var(--wb-mint)" };

/** Desenho de um elemento (segmento, ponto, arco ou região) com o seu rótulo. */
function FigureElement({
  geo,
  color,
  text,
  animated,
  delayMs,
  rate,
}: {
  geo: ElementGeo;
  color: string;
  text: string | null;
  animated: boolean;
  delayMs: number;
  rate: number;
}) {
  const shape = geo.shape;
  const drawStyle = cssVars({ "--wb-dur": dur(650, rate), "--wb-delay": dur(delayMs, rate) });
  const fadeStyle = cssVars({ "--wb-dur": dur(450, rate), "--wb-delay": dur(delayMs + 450, rate) });
  const dashed = shape.kind === "segment" && shape.hidden;
  return (
    <g>
      {shape.kind === "region" ? (
        <path
          d={pointsToPath(shape.pts, true)}
          fill={color}
          fillOpacity={0.16}
          stroke="none"
          className={cn(animated && "wb-fade-in")}
          style={drawStyle}
        />
      ) : shape.kind === "point" ? (
        <circle
          cx={shape.at.x}
          cy={shape.at.y}
          r={5}
          fill={color}
          className={cn(animated && "wb-fade-in")}
          style={drawStyle}
        />
      ) : (
        <path
          d={pointsToPath(shape.pts)}
          pathLength={animated && !dashed ? 1 : undefined}
          fill="none"
          stroke={color}
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeDasharray={dashed ? "7 7" : undefined}
          className={cn(animated && (dashed ? "wb-fade-in" : "wb-draw"))}
          style={drawStyle}
        />
      )}
      {text && (
        <text
          x={geo.labelAt.x}
          y={geo.labelAt.y}
          textAnchor={geo.anchor}
          className={cn("wb-label", animated && "wb-fade-in")}
          style={{ ...fadeStyle, fill: color }}
        >
          {text}
        </text>
      )}
    </g>
  );
}

/** Figura plana ou sólido 3D: contorno traçado como giz, escondidas tracejadas. */
function Figure({ item, rate }: { item: FigureItem; rate: number }) {
  const g = useMemo(() => figureGeometry(item.spec), [item.spec]);
  const total = figureDuration(item.spec.kind);
  const step = total / Math.max(1, g.strokes.length);
  const labels = Object.entries(item.labels).filter(([k]) => g.elements[k]);
  // Posições dos rótulos (iniciais + destaques), sem sobreposição.
  const spots = spreadLabels([
    ...labels.map(([k]) => g.elements[k]!.labelAt),
    ...item.reveals.map((r) => g.elements[r.element]?.labelAt ?? { x: -999, y: -999 }),
  ]);
  const alt = t.figureAlt(t.figureNames[item.spec.kind], labels.map(([, v]) => v).join(", "));

  return (
    <div className="wb-block max-w-[400px]">
      <svg viewBox={`0 0 ${g.width} ${g.height}`} role="img" aria-label={alt}>
        {g.strokes.map((st, i) => (
          <path
            key={i}
            d={pointsToPath(st.pts, st.closed)}
            pathLength={item.animated && !st.hidden ? 1 : undefined}
            fill="none"
            stroke={st.hidden ? "#f4f4f580" : "var(--wb-chalk)"}
            strokeWidth={st.hidden ? 2.4 : 3.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={st.hidden ? "7 7" : undefined}
            className={cn(item.animated && (st.hidden ? "wb-fade-in" : "wb-draw"))}
            style={cssVars({ "--wb-dur": dur(step, rate), "--wb-delay": dur(i * step, rate) })}
          />
        ))}
        {labels.map(([k, text], i) => {
          const geo = { ...g.elements[k]!, labelAt: spots[i]! };
          // Elementos que já fazem parte do contorno (lados) ficam em giz; os outros, em âmbar.
          const onOutline = geo.shape.kind === "segment" && !geo.shape.hidden && isOutline(k);
          return (
            <FigureElement
              key={k}
              geo={geo}
              color={
                onOutline || geo.shape.kind === "point" ? "var(--wb-chalk)" : "var(--wb-amber)"
              }
              text={text}
              animated={item.animated}
              delayMs={total}
              rate={rate}
            />
          );
        })}
        {item.reveals.map((r, i) => {
          const base = g.elements[r.element];
          if (!base) return null;
          const geo = { ...base, labelAt: spots[labels.length + i]! };
          return (
            <FigureElement
              key={r.id}
              geo={geo}
              color={COLOR_VAR[r.color]}
              text={r.text}
              animated={r.animated}
              delayMs={0}
              rate={rate}
            />
          );
        })}
      </svg>
    </div>
  );
}

/** Elementos que coincidem com linhas do contorno (o rótulo basta). */
function isOutline(element: string): boolean {
  return ["side", "width", "height", "depth", "a", "b", "c", "edge"].includes(element);
}
