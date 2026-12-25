"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useReducedMotion } from "motion/react";

// Decoração de Natal da home: guirlanda com luzes e bolas pendurada no topo
// da hero, neve e brilhos em primeiro plano. Só roda com a página no topo;
// ao rolar, tudo some e o loop de animação para de verdade (sem custo de
// CPU no resto da página). Nada aqui recebe clique.

// Mesmo limiar da PerksBar, pra faixa e enfeites recolherem juntos.
const TOP_THRESHOLD = 6;
const FADE_MS = 500;

// Aparece sozinha de 1º de dezembro a 6 de janeiro (Dia de Reis).
function inSeason() {
  const now = new Date();
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
}

function subscribeScroll(cb: () => void) {
  window.addEventListener("scroll", cb, { passive: true });
  return () => window.removeEventListener("scroll", cb);
}
function subscribeResize(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}

// Aleatório com semente: a guirlanda sai idêntica a cada redesenho.
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const GARLAND_HEIGHT = 110;
const NEEDLES = ["#26402d", "#34553c", "#47694d", "#64866a", "#8ba890"];
const BAUBLES = [
  ["#fff3cf", "#d9b25f", "#8a6420"],
  ["#f3b3ad", "#a62b32", "#5c1118"],
  ["#ffffff", "#c3d3c6", "#6f8573"],
];

function garlandShape(width: number) {
  const small = width < 768;
  const swags = Math.max(2, Math.round(width / (small ? 125 : 300)));
  const span = width / swags;
  const sag = small ? 20 : 40;
  const yAt = (x: number) => {
    const t = (((x % span) + span) % span) / span;
    return 6 + sag * 4 * t * (1 - t);
  };
  return { small, swags, span, yAt };
}

function drawGarland(canvas: HTMLCanvasElement, width: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * dpr;
  canvas.height = GARLAND_HEIGHT * dpr;
  ctx.scale(dpr, dpr);
  ctx.lineCap = "round";
  const { small, yAt } = garlandShape(width);
  const rand = seeded(2412);
  const reach = small ? 11 : 16;

  // Camadas do tom escuro (fundo) pro claro (pontas), dando volume.
  NEEDLES.forEach((color, layer) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    const step = layer < 3 ? 0.9 : 2;
    for (let x = -10; x < width + 10; x += step) {
      const y = yAt(x) + (rand() - 0.5) * 7;
      const slope = Math.atan2(yAt(x + 1) - yAt(x), 1);
      const side = rand() < 0.5 ? -1 : 1;
      const angle = slope + side * (0.35 + rand() * 1.1);
      const len = reach * (0.55 + rand() * 0.6) * (1 - layer * 0.07);
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    }
    ctx.stroke();
  });

  // Neve pousada na parte de cima dos ramos.
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let x = 0; x < width; x += 3) {
    if (rand() < 0.45) continue;
    ctx.beginPath();
    ctx.arc(x, yAt(x) - 4 + (rand() - 0.5) * 8, 0.7 + rand() * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

type Flake = {
  x: number;
  y: number;
  r: number;
  vy: number;
  sway: number;
  phase: number;
  spin: number;
  sprite: number;
  alpha: number;
};
type Spark = { x: number; y: number; r: number; born: number; life: number };

// O site é claro: neve branca pura sumiria no fundo. Cada floco leva uma
// sombra sálvia que o recorta tanto no creme quanto nas fotos.
function flakeSprites() {
  const make = (draw: (c: CanvasRenderingContext2D) => void) => {
    const el = document.createElement("canvas");
    el.width = el.height = 64;
    const c = el.getContext("2d");
    if (c) {
      c.translate(32, 32);
      c.shadowColor = "rgba(62,84,70,0.6)";
      c.shadowBlur = 7;
      draw(c);
    }
    return el;
  };
  const soft = make((c) => {
    const g = c.createRadialGradient(0, 0, 4, 0, 0, 22);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.65, "rgba(255,255,255,0.95)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 22, 0, Math.PI * 2);
    c.fill();
  });
  const crystal = make((c) => {
    c.strokeStyle = "#fff";
    c.lineWidth = 3.4;
    c.lineCap = "round";
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      c.moveTo(0, 0);
      c.lineTo(0, -24);
      c.moveTo(0, -13);
      c.lineTo(-7, -20);
      c.moveTo(0, -13);
      c.lineTo(7, -20);
    }
    c.stroke();
  });
  return [soft, crystal];
}

function drawSpark(ctx: CanvasRenderingContext2D, s: Spark, now: number) {
  const t = (now - s.born) / s.life;
  const k = Math.sin(Math.PI * t);
  const r = s.r * (0.4 + 0.6 * k);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(t * 0.6);
  ctx.globalAlpha = k;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.3);
  glow.addColorStop(0, "rgba(255,214,120,0.6)");
  glow.addColorStop(1, "rgba(255,214,120,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
  // Estrela de 4 pontas
  ctx.fillStyle = "#e9bb55";
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const b = a + Math.PI / 4;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(b) * r * 0.16, Math.sin(b) * r * 0.16);
  }
  ctx.fill();
  ctx.fillStyle = "#fffaf0";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function useSnow(
  ref: React.RefObject<HTMLCanvasElement | null>,
  running: boolean,
  width: number,
) {
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!running || !canvas || !ctx) return;

    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sprites = flakeSprites();
    const count = Math.round(Math.min(130, Math.max(42, (width * height) / 9500)));
    const flakes: Flake[] = Array.from({ length: count }, () => {
      const depth = Math.random() ** 1.7;
      const crystal = depth > 0.3 && Math.random() < 0.4;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: 2.2 + depth * 5 + (crystal ? 3 : 0),
        vy: 22 + depth * 42,
        sway: 8 + Math.random() * 20,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.9,
        sprite: crystal ? 1 : 0,
        alpha: 0.6 + depth * 0.4,
      };
    });
    let sparks: Spark[] = [];
    let nextSpark = 0;
    let last = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      // Teto no dt: voltar de outra aba não faz a neve "pular".
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += f.vy * dt;
        if (f.y > height + 16) {
          f.y = -16;
          f.x = Math.random() * width;
        }
        ctx.save();
        ctx.globalAlpha = f.alpha;
        ctx.translate(f.x + Math.sin(t * 0.7 + f.phase) * f.sway, f.y);
        ctx.rotate(t * f.spin);
        // O desenho ocupa ~3/4 do sprite; o resto é sombra.
        const size = f.r * 2.7;
        ctx.drawImage(sprites[f.sprite], -size / 2, -size / 2, size, size);
        ctx.restore();
      }

      if (now > nextSpark) {
        nextSpark = now + (width < 768 ? 260 : 110);
        sparks.push({
          x: Math.random() * width,
          y: 90 + Math.random() * (height - 90),
          r: 8 + Math.random() * 12,
          born: now,
          life: 1300 + Math.random() * 1200,
        });
      }
      sparks = sparks.filter((s) => now - s.born < s.life);
      for (const s of sparks) drawSpark(ctx, s, now);

      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // Ao parar, o último quadro fica no canvas enquanto o CSS esmaece.
    return () => cancelAnimationFrame(frame);
  }, [ref, running, width]);
}

export function ChristmasOverlay() {
  const reduceMotion = useReducedMotion();
  const atTop = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY <= TOP_THRESHOLD,
    () => false,
  );
  // 0 no servidor e fora de época: nada é renderizado.
  const width = useSyncExternalStore(
    subscribeResize,
    () => (inSeason() ? document.documentElement.clientWidth : 0),
    () => 0,
  );

  const garlandRef = useRef<HTMLCanvasElement>(null);
  const snowRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (garlandRef.current && width) drawGarland(garlandRef.current, width);
  }, [width]);

  useSnow(snowRef, atTop && width > 0 && !reduceMotion, width);

  const { lights, baubles, small } = useMemo(() => {
    const shape = garlandShape(Math.max(width, 1));
    const rand = seeded(77);
    const gap = shape.small ? 27 : 36;
    return {
      small: shape.small,
      lights: Array.from({ length: Math.floor(width / gap) }, (_, i) => {
        const x = gap / 2 + i * gap;
        return { x, y: shape.yAt(x) + (rand() - 0.3) * 12, delay: -rand() * 3 };
      }),
      // Uma bola em cada emenda e uma menor no meio de cada curva.
      baubles: Array.from({ length: shape.swags * 2 - 1 }, (_, i) => {
        const x = ((i + 1) * shape.span) / 2;
        const middle = i % 2 === 0;
        return {
          x,
          y: shape.yAt(x),
          string: middle ? (shape.small ? 12 : 17) : 28 + rand() * 14,
          size: (middle ? 19 : 27) * (shape.small ? 0.8 : 1),
          color: BAUBLES[i % BAUBLES.length],
          delay: -rand() * 5,
        };
      }),
    };
  }, [width]);

  if (!width) return null;

  const fade: React.CSSProperties = {
    opacity: atTop ? 1 : 0,
    visibility: atTop ? "visible" : "hidden",
    transition: `opacity ${FADE_MS}ms ease, visibility 0s linear ${atTop ? 0 : FADE_MS}ms`,
  };

  return (
    <div aria-hidden="true" data-christmas={atTop ? "on" : "off"}>
      {/* z-30: acima da hero, abaixo do header e dos menus dele. */}
      <div className="pointer-events-none relative z-30 h-0">
        <div className="absolute inset-x-0 top-0 h-40 overflow-hidden" style={fade}>
          {baubles.map((b) => (
            <div
              key={b.x}
              className="df-xmas-sway absolute"
              style={{ left: b.x, top: b.y, animationDelay: `${b.delay}s` }}
            >
              <span
                className="absolute w-px bg-[#b8954a]"
                style={{ left: 0, top: 0, height: b.string }}
              />
              <span
                className="absolute rounded-[2px] bg-[#c9a45c]"
                style={{ left: -3, top: b.string - 3, width: 7, height: 5 }}
              />
              <span
                className="absolute rounded-full"
                style={{
                  left: -b.size / 2,
                  top: b.string + 1,
                  width: b.size,
                  height: b.size,
                  background: `radial-gradient(circle at 32% 28%, ${b.color[0]} 0%, ${b.color[1]} 42%, ${b.color[2]} 100%)`,
                  boxShadow: "0 5px 10px rgba(49,63,50,0.28)",
                }}
              />
            </div>
          ))}
          <canvas
            ref={garlandRef}
            className="absolute left-0 top-0"
            style={{ width, height: GARLAND_HEIGHT }}
          />
          {lights.map((l) => (
            <span
              key={l.x}
              className="df-xmas-light absolute rounded-full"
              style={{
                left: l.x,
                top: l.y,
                width: small ? 5 : 6,
                height: small ? 5 : 6,
                animationDelay: `${l.delay}s`,
              }}
            />
          ))}
        </div>
      </div>

      {/* z-[44]: acima do conteúdo e do header, abaixo do aviso da filial
          (45), do aviso de cookies (60) e da tela de carregamento (100). */}
      {!reduceMotion && (
        <canvas
          ref={snowRef}
          className="pointer-events-none fixed inset-0 z-[44] h-full w-full"
          style={fade}
        />
      )}
    </div>
  );
}
