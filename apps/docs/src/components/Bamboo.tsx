"use client";

// Bamboo, drawn in the logo's greens and its rounded segments: a stand of
// stalks that sways in a light breeze and leans away from the pointer as it
// passes. bamboo-stands.ts lays out the stand the docs use, and
// CornerBamboo.tsx and bamboo.css place it on the page. It's decoration
// only: hidden from screen readers, never in the way of a click
// (`pointer-events: none`), and still for readers who ask for reduced
// motion.
//
// Bamboo is stiff, so each stalk moves mostly as one piece: it tilts at its
// base against a strong spring. A second, stiffer spring lets it bow a
// little along its length, trailing the tilt, so it doesn't move like a
// rod. The wind and the pointer push on both. The breeze reaches each stalk
// by where it stands on the page, so a gust crosses from left to right.
//
// The stand rides on the screen, so scrolling carries it through the page
// like a lift: as the page starts to scroll down it drops, and its weight
// eases for a moment, and as it stops it grows heavier. A heavier stand
// sags further the way it already leans and its leaves droop; a lighter one
// rises toward upright and its leaves lift. Only a change of speed does
// this, never a steady scroll, as in a lift.

import { type CSSProperties, useEffect, useRef } from "react";

export const LIGHT = "#66ab60";
export const DARK = "#4f844b";

// The gap between segments, where the logo shows the background.
const NODE_GAP = 3;

export type Leaf = {
  // The node the leaf grows from: the top of this segment.
  node: number;
  // Which way it points: 1 to the right, -1 to the left.
  side: 1 | -1;
  length: number;
  // Its angle at rest, in degrees below horizontal, whichever way the
  // stalk leans.
  droop: number;
};

export type Stalk = {
  // Where it grows from, usually off the screen.
  x: number;
  y: number;
  // Its angle at rest, in degrees from upright: negative leans left.
  lean: number;
  segments: number;
  segmentLength: number;
  width: number;
  color: string;
  leaves: Leaf[];
};

export type Stand = {
  // The SVG's own units. The page sets its size on the page. Stalks
  // should enter from past an edge the stand sits against, and stay clear
  // of its other edges as they sway.
  width: number;
  height: number;
  // Back to front.
  stalks: Stalk[];
};

// Segments are longest in the middle of a stalk, as bamboo's are.
function segmentLength(stalk: Stalk, i: number): number {
  return (
    stalk.segmentLength *
    (0.82 + 0.3 * Math.sin((Math.PI * (i + 0.5)) / stalk.segments))
  );
}

// Stalks taper toward the top.
function segmentWidth(stalk: Stalk, i: number): number {
  return stalk.width * (1 - (0.4 * i) / stalk.segments);
}

function leafPath(length: number): string {
  const l = length;
  return `M0 0 Q${l * 0.35} ${-l * 0.17} ${l} 0 Q${l * 0.4} ${l * 0.13} 0 0Z`;
}

// A leaf hangs from its node: turned back by the stalk's angle there, so it
// droops the same way however the stalk leans.
function leafTransform(leaf: Leaf, stalkAngle: number, bend: number): string {
  const turn = leaf.droop + bend;
  return `rotate(${(-stalkAngle).toFixed(3)}) scale(${leaf.side} 1) rotate(${turn.toFixed(3)})`;
}

const DEGREES = 180 / Math.PI;

// The springs: how stiff each is, and how quickly it stops swinging. A
// stalk swings back and forth about once every second and a half, and a
// leaf a little quicker. Every push below is the angle it would hold the
// spring at, so a softer spring swings slower but no further; keep each
// damping at the same share of its stiffness's square root, or the swings
// die away sooner or later.
const TILT_STIFFNESS = 17;
const TILT_DAMPING = 3.1;
const BOW_STIFFNESS = 52;
const BOW_DAMPING = 4.6;
const LEAF_STIFFNESS = 30;
const LEAF_DAMPING = 3.5;

// Gravity, in CSS pixels per second squared, taking a CSS pixel as the
// quarter-millimetre it is meant to be. A quick flick of the page
// accelerates it about this much, so it can about double the stand's weight
// or take it all away.
const GRAVITY = 37_000;
// How much further the stand bends with twice its weight: the radians a
// stalk lying flat would tilt and bow, and a level leaf droop.
const SAG_TILT = 0.2;
const SAG_BOW = 0.14;
const SAG_LEAF = 0.2;

export function Bamboo({
  stand,
  className,
  style,
}: {
  stand: Stand;
  className?: string;
  style?: CSSProperties;
}) {
  const { width: viewWidth, height: viewHeight, stalks } = stand;
  // Each segment's `<g>`, which turns it, and each leaf's.
  const segmentRefs = useRef<(SVGGElement | null)[][]>(stalks.map(() => []));
  const leafRefs = useRef<(SVGGElement | null)[][]>(stalks.map(() => []));
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const sim = stalks.map((stalk) => ({
      // The tilt at the base and the bow along the stalk, in radians (the
      // bow is the angle it adds at the top), and how fast each changes.
      tilt: 0,
      tiltSpeed: 0,
      bow: 0,
      bowSpeed: 0,
      leafBend: new Float64Array(stalk.leaves.length),
      leafSpeed: new Float64Array(stalk.leaves.length),
      // Where each node is now, in the SVG's units, for the pointer.
      nodeX: new Float64Array(stalk.segments),
      nodeY: new Float64Array(stalk.segments),
    }));

    // The pointer, in the SVG's units, and its smoothed velocity.
    const pointer = { x: -1e4, y: -1e4, vx: 0, vy: 0, seen: false };
    // How the SVG's units sit on the screen: its scale and where its origin
    // is, in CSS pixels. It only scales, so this is all of it.
    const screen = { scale: 1, left: 0, top: 0 };
    const measure = () => {
      const m = svg.getScreenCTM();
      if (m) Object.assign(screen, { scale: m.a || 1, left: m.e, top: m.f });
    };
    measure();
    let lastMove = 0;

    // The page's scroll, its smoothed speed and acceleration in CSS pixels
    // per second (and per second squared), and the weight the stand gains
    // from it: 0 at rest, 1 for twice its weight, -1 for none.
    const scroll = { y: window.scrollY, speed: 0, accel: 0, weight: 0 };

    const onMove = (event: PointerEvent) => {
      const x = (event.clientX - screen.left) / screen.scale;
      const y = (event.clientY - screen.top) / screen.scale;
      const now = event.timeStamp;
      if (pointer.seen && now > lastMove) {
        const dt = Math.min((now - lastMove) / 1000, 0.1);
        const blend = Math.min(dt * 12, 1);
        pointer.vx += ((x - pointer.x) / dt - pointer.vx) * blend;
        pointer.vy += ((y - pointer.y) / dt - pointer.vy) * blend;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.seen = true;
      lastMove = now;
    };
    const onLeave = () => {
      pointer.x = pointer.y = -1e4;
      pointer.seen = false;
    };
    // Its size can change without the window's: the page sets it.
    const resizes = new ResizeObserver(measure);
    resizes.observe(svg);

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", measure);

    // The breeze, as the angle in radians it would hold a stalk at: slow
    // swells built from sines whose periods don't line up, so it never
    // repeats, plus a quicker flutter. It reaches each stalk by where the
    // stalk stands on the page, so a gust crosses the page from left to
    // right, through every stand.
    const breeze = (t: number, s: number, pageX: number) => {
      const at = t - pageX / 500;
      const swell =
        0.5 * Math.sin(0.23 * at + 0.7) +
        0.3 * Math.sin(0.57 * at + 2.1) +
        0.2 * Math.sin(1.13 * at + 4.4);
      const flutter =
        0.6 * Math.sin(1.9 * t + s * 1.7) + 0.4 * Math.sin(3.1 * t + s * 3.9);
      return (0.4 + 0.6 * swell + 0.12 * flutter) / DEGREES;
    };

    const STEP = 1 / 120;
    const REACH = 60;
    const MAX_SPEED = 1200;
    let time = 0;
    let last = performance.now();
    let frame = 0;

    const step = (dt: number) => {
      time += dt;
      // The pointer's push fades a little after it stops.
      const fade = Math.exp(-dt * 4);
      pointer.vx *= fade;
      pointer.vy *= fade;
      const pointerSpeed = Math.min(
        Math.hypot(pointer.vx, pointer.vy),
        MAX_SPEED,
      );

      stalks.forEach((stalk, s) => {
        const state = sim[s]!;
        const n = stalk.segments;
        const wind = breeze(time, s, screen.left + stalk.x * screen.scale);

        // The way the stalk's top moves as it tilts further: across it, to
        // the right of the way it grows.
        const angle = stalk.lean / DEGREES + state.tilt;
        const acrossX = Math.cos(angle);
        const acrossY = Math.sin(angle);
        const drift = Math.max(
          -MAX_SPEED,
          Math.min(pointer.vx * acrossX + pointer.vy * acrossY, MAX_SPEED),
        );

        // How hard the pointer pushes at each node: away from it, more the
        // nearer and faster it passes, with a little push when it rests.
        // Part of the push follows the pointer's way, as the air behind a
        // passing hand does, so a stalk it passes isn't flung back the
        // other way the moment the pointer is past. A push further along the
        // stalk has more leverage, and bows it more.
        let tiltPush = 0;
        let bowPush = 0;
        for (let i = 0; i < n; i++) {
          const dx = state.nodeX[i]! - pointer.x;
          const dy = state.nodeY[i]! - pointer.y;
          const near = Math.exp(-(dx * dx + dy * dy) / (REACH * REACH));
          if (near < 1e-3) continue;
          const away = Math.tanh((dx * acrossX + dy * acrossY) / 18);
          const push =
            near *
            (away * (0.15 + pointerSpeed / 2000) + (0.4 * drift) / MAX_SPEED);
          const height = (i + 1) / n;
          tiltPush += push * height;
          bowPush += push * height * height;
        }

        // The weight the scroll adds pulls the stalk further the way it
        // already leans, more the further it leans.
        const sag = scroll.weight * Math.sin(angle);

        // In radians, the angle each push would hold the stalk at.
        const tiltTarget = wind + tiltPush * 0.045 + sag * SAG_TILT;
        const bowTarget = 0.6 * wind + bowPush * 0.032 + sag * SAG_BOW;

        const tiltAccel =
          TILT_STIFFNESS * (tiltTarget - state.tilt) -
          TILT_DAMPING * state.tiltSpeed;
        state.tiltSpeed += tiltAccel * dt;
        state.tilt += state.tiltSpeed * dt;

        // The top's weight holds it back as the base tilts, so the stalk
        // bows against the tilt for a moment.
        const bowAccel =
          BOW_STIFFNESS * (bowTarget - state.bow) -
          BOW_DAMPING * state.bowSpeed -
          0.4 * tiltAccel;
        state.bowSpeed += bowAccel * dt;
        state.bow += state.bowSpeed * dt;

        stalk.leaves.forEach((leaf, l) => {
          // Leaves are lighter than the stalk: they flick against its
          // swing and flutter a little on their own.
          const spin = state.tiltSpeed + (state.bowSpeed * (leaf.node + 1)) / n;
          const flutter = 0.004 * Math.sin(2.7 * time + l * 2 + s);
          // Weight pulls hardest on a leaf held level.
          const droop =
            SAG_LEAF *
            scroll.weight *
            Math.cos((leaf.droop + state.leafBend[l]! * DEGREES) / DEGREES);
          const target = droop - 0.1 * leaf.side * spin + flutter;
          const accel =
            LEAF_STIFFNESS * (target - state.leafBend[l]!) -
            LEAF_DAMPING * state.leafSpeed[l]!;
          state.leafSpeed[l]! += accel * dt;
          state.leafBend[l]! += state.leafSpeed[l]! * dt;
        });
      });
    };

    const draw = () => {
      stalks.forEach((stalk, s) => {
        const state = sim[s]!;
        const n = stalk.segments;
        // The bow is spread evenly over the joints, so the stalk curves.
        const joint = state.bow / n;
        let angle = 0;
        let x = stalk.x;
        let y = stalk.y;
        const nodeAngle = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          const turn =
            i === 0 ? stalk.lean / DEGREES + state.tilt + joint : joint;
          angle += turn;
          nodeAngle[i] = angle * DEGREES;
          const length = segmentLength(stalk, i);
          x += Math.sin(angle) * length;
          y -= Math.cos(angle) * length;
          state.nodeX[i] = x;
          state.nodeY[i] = y;
          segmentRefs.current[s]?.[i]?.setAttribute(
            "transform",
            `rotate(${(turn * DEGREES).toFixed(3)})`,
          );
        }
        stalk.leaves.forEach((leaf, l) => {
          leafRefs.current[s]?.[l]?.setAttribute(
            "transform",
            leafTransform(
              leaf,
              nodeAngle[leaf.node]!,
              state.leafBend[l]! * DEGREES,
            ),
          );
        });
      });
    };

    // Reads how the page's scroll has changed since the last frame.
    const followScroll = (dt: number) => {
      const y = window.scrollY;
      const moved = y - scroll.y;
      scroll.y = y;
      // A jump of more than a screen in one frame is a link or a new page,
      // not a scroll: nothing carried the stand there.
      const speed =
        Math.abs(moved) > window.innerHeight ? scroll.speed : moved / dt;
      // Scroll events come in steps, so both are smoothed over a few frames.
      const blend = Math.min(dt * 25, 1);
      const before = scroll.speed;
      scroll.speed += (speed - scroll.speed) * blend;
      scroll.accel += ((scroll.speed - before) / dt - scroll.accel) * blend;
      // Dropping, as the page starts down, makes it lighter.
      scroll.weight = Math.max(-1.5, Math.min(-scroll.accel / GRAVITY, 1.5));
    };

    const tick = (now: number) => {
      // After a hidden tab or a slow frame, pick up where it left off
      // rather than catching up.
      let elapsed = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (elapsed > 0) followScroll(elapsed);
      while (elapsed > 0) {
        const dt = Math.min(elapsed, STEP);
        step(dt);
        elapsed -= dt;
      }
      draw();
      frame = requestAnimationFrame(tick);
    };

    // Let the breeze settle the stalks before they're first seen moving.
    for (let i = 0; i < 360; i++) step(STEP);
    draw();
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", measure);
      resizes.disconnect();
    };
  }, [stalks]);

  const renderSegment = (stalk: Stalk, s: number, i: number) => {
    const length = segmentLength(stalk, i);
    const width = segmentWidth(stalk, i);
    const leafColor = stalk.color === LIGHT ? DARK : LIGHT;
    return (
      <g
        ref={(el) => {
          (segmentRefs.current[s] ??= [])[i] = el;
        }}
        transform={i === 0 ? `rotate(${stalk.lean})` : undefined}
      >
        <rect
          x={-width / 2}
          y={-length + NODE_GAP / 2}
          width={width}
          height={length - NODE_GAP}
          // The top segment is rounded off, as a growing tip is.
          rx={i + 1 === stalk.segments ? width / 2 : Math.min(width * 0.32, 4)}
          fill={stalk.color}
        />
        <g transform={`translate(0 ${-length})`}>
          {stalk.leaves.map((leaf, l) =>
            leaf.node === i ? (
              <g
                key={l}
                ref={(el) => {
                  (leafRefs.current[s] ??= [])[l] = el;
                }}
                transform={leafTransform(leaf, stalk.lean, 0)}
              >
                <path d={leafPath(leaf.length)} fill={leafColor} />
              </g>
            ) : null,
          )}
          {i + 1 < stalk.segments ? renderSegment(stalk, s, i + 1) : null}
        </g>
      </g>
    );
  };

  return (
    <svg
      ref={svgRef}
      className={className}
      style={style}
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      aria-hidden="true"
      focusable="false"
    >
      {stalks.map((stalk, s) => (
        <g key={s} transform={`translate(${stalk.x} ${stalk.y})`}>
          {renderSegment(stalk, s, 0)}
        </g>
      ))}
    </svg>
  );
}
