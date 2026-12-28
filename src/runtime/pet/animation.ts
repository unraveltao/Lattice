/**
 * 纯桌宠动画数学。
 *
 * Track 数据只在 Runtime 内存里使用；这份模块不定义皮肤 JSON 或落盘格式。
 * Base / Secondary 的合成遵循 Rig Reference 已确认的语义，Overlay 暂留作扩展位。
 */

export type AnimationChannel = "base" | "secondary" | "overlay";
export type Vec2 = readonly [number, number];

export interface AnimationTransform {
  translation: Vec2;
  rotation: number;
  scale: Vec2;
}

/** Unspecified components resolve to Identity at that keyframe. */
export interface AnimationKeyframe extends Partial<AnimationTransform> {
  timeMs: number;
}

export interface AnimationTrack {
  node: string;
  channel: AnimationChannel;
  keyframes: readonly AnimationKeyframe[];
}

export interface AnimationClip {
  durationMs: number;
  loop: boolean;
  tracks: readonly AnimationTrack[];
}

export interface RigNode {
  id: string;
  parent: string | null;
  /** Pivot in the original model canvas coordinate space. */
  pivot: Vec2;
}

/** Canvas2D affine matrix [a, b, c, d, e, f]. */
export type Affine2D = readonly [number, number, number, number, number, number];

interface SampledKeyframe extends AnimationTransform {
  timeMs: number;
}

const IDENTITY: AnimationTransform = {
  translation: [0, 0],
  rotation: 0,
  scale: [1, 1],
};

const IDENTITY_MATRIX: Affine2D = [1, 0, 0, 1, 0, 0];

function finite(value: number, label: string): void {
  if (!Number.isFinite(value)) throw new Error(`${label} must be finite`);
}

function normalizeTime(clip: AnimationClip, timeMs: number): number {
  finite(clip.durationMs, "clip.durationMs");
  finite(timeMs, "timeMs");
  if (clip.durationMs <= 0) throw new Error("clip.durationMs must be positive");
  if (!clip.loop) return Math.min(clip.durationMs, Math.max(0, timeMs));
  return ((timeMs % clip.durationMs) + clip.durationMs) % clip.durationMs;
}

function transformAt(frame: AnimationKeyframe): SampledKeyframe {
  const translation = frame.translation ?? IDENTITY.translation;
  const scale = frame.scale ?? IDENTITY.scale;
  finite(frame.timeMs, "keyframe.timeMs");
  finite(translation[0], "keyframe.translation.x");
  finite(translation[1], "keyframe.translation.y");
  finite(frame.rotation ?? 0, "keyframe.rotation");
  finite(scale[0], "keyframe.scale.x");
  finite(scale[1], "keyframe.scale.y");
  return { timeMs: frame.timeMs, translation, rotation: frame.rotation ?? 0, scale };
}

function lerp(a: number, b: number, amount: number): number {
  return a + (b - a) * amount;
}

function interpolate(
  previous: AnimationTransform,
  next: AnimationTransform,
  timeMs: number,
  previousTime: number,
  nextTime: number,
): AnimationTransform {
  const amount = (timeMs - previousTime) / (nextTime - previousTime);
  return {
    translation: [
      lerp(previous.translation[0], next.translation[0], amount),
      lerp(previous.translation[1], next.translation[1], amount),
    ],
    rotation: lerp(previous.rotation, next.rotation, amount),
    scale: [
      lerp(previous.scale[0], next.scale[0], amount),
      lerp(previous.scale[1], next.scale[1], amount),
    ],
  };
}

function sampleTrack(
  track: AnimationTrack,
  timeMs: number,
  durationMs: number,
  loop: boolean,
): AnimationTransform {
  if (track.keyframes.length === 0) throw new Error(`track ${track.node} has no keyframes`);
  const frames = track.keyframes.map(transformAt);
  let previous: SampledKeyframe | undefined;
  for (const next of frames) {
    if (next.timeMs < 0 || next.timeMs > durationMs) {
      throw new Error(`track ${track.node} has a keyframe outside its clip`);
    }
    if (previous && next.timeMs <= previous.timeMs) {
      throw new Error(`track ${track.node} keyframes must be strictly ordered within the clip`);
    }
    previous = next;
  }

  const first = frames[0];
  const last = frames[frames.length - 1];
  if (frames.length === 1 || timeMs === first.timeMs) return first;
  if (timeMs < first.timeMs) {
    if (!loop) return first;
    return interpolate(last, first, timeMs, last.timeMs - durationMs, first.timeMs);
  }
  for (let index = 1; index < frames.length; index += 1) {
    const next = frames[index];
    if (timeMs <= next.timeMs) {
      return interpolate(frames[index - 1], next, timeMs, frames[index - 1].timeMs, next.timeMs);
    }
  }
  if (!loop) return last;
  return interpolate(last, first, timeMs, last.timeMs, first.timeMs + durationMs);
}

function addTransforms(a: AnimationTransform, b: AnimationTransform): AnimationTransform {
  return {
    translation: [a.translation[0] + b.translation[0], a.translation[1] + b.translation[1]],
    rotation: a.rotation + b.rotation,
    scale: [a.scale[0] * b.scale[0], a.scale[1] * b.scale[1]],
  };
}

/**
 * Sample a clip and combine its channels per RigNode.
 * Missing tracks resolve to Identity. Overlay tracks are validated but reserved and ignored.
 */
export function evaluateAnimation(
  clip: AnimationClip,
  timeMs: number,
): Record<string, AnimationTransform> {
  const time = normalizeTime(clip, timeMs);
  const channels = new Map<string, { base?: AnimationTransform; secondary?: AnimationTransform }>();
  const seen = new Set<string>();

  for (const track of clip.tracks) {
    if (!track.node) throw new Error("track.node must not be empty");
    if (track.channel !== "base" && track.channel !== "secondary" && track.channel !== "overlay") {
      throw new Error(`unknown animation channel: ${String(track.channel)}`);
    }
    const key = `${track.node}\0${track.channel}`;
    if (seen.has(key)) throw new Error(`duplicate ${track.channel} track for ${track.node}`);
    seen.add(key);

    const sampled = sampleTrack(track, time, clip.durationMs, clip.loop);
    const entry = channels.get(track.node) ?? {};
    if (track.channel === "base") entry.base = sampled;
    if (track.channel === "secondary") entry.secondary = sampled;
    channels.set(track.node, entry);
  }

  const result = Object.create(null) as Record<string, AnimationTransform>;
  for (const [node, value] of channels) {
    result[node] = addTransforms(value.base ?? IDENTITY, value.secondary ?? IDENTITY);
  }
  return result;
}

function multiply(parent: Affine2D, local: Affine2D): Affine2D {
  const [a, b, c, d, e, f] = parent;
  const [g, h, i, j, k, l] = local;
  return [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ];
}

function localMatrix(transform: AnimationTransform, pivot: Vec2): Affine2D {
  const [tx, ty] = transform.translation;
  const [sx, sy] = transform.scale;
  finite(tx, "transform.translation.x");
  finite(ty, "transform.translation.y");
  finite(transform.rotation, "transform.rotation");
  finite(sx, "transform.scale.x");
  finite(sy, "transform.scale.y");
  finite(pivot[0], "pivot.x");
  finite(pivot[1], "pivot.y");
  const cosine = Math.cos(transform.rotation);
  const sine = Math.sin(transform.rotation);
  const a = cosine * sx;
  const b = sine * sx;
  const c = -sine * sy;
  const d = cosine * sy;
  const [px, py] = pivot;
  return [a, b, c, d, px + tx - a * px - c * py, py + ty - b * px - d * py];
}

/** Resolve local node transforms into model-space world matrices, independent of input order. */
export function evaluateRig(
  nodes: readonly RigNode[],
  localTransforms: Readonly<Record<string, AnimationTransform>> = {},
): Record<string, Affine2D> {
  const byId = new Map<string, RigNode>();
  for (const node of nodes) {
    if (!node.id || byId.has(node.id)) throw new Error(`duplicate or empty RigNode id: ${node.id}`);
    byId.set(node.id, node);
  }
  for (const id of Object.keys(localTransforms)) {
    if (!byId.has(id)) throw new Error(`animation references unknown RigNode: ${id}`);
  }

  const world = Object.create(null) as Record<string, Affine2D>;
  const visiting = new Set<string>();
  const resolve = (id: string): Affine2D => {
    if (Object.prototype.hasOwnProperty.call(world, id)) return world[id];
    const node = byId.get(id);
    if (!node) throw new Error(`unknown RigNode: ${id}`);
    if (visiting.has(id)) throw new Error(`RigNode cycle at ${id}`);
    visiting.add(id);

    const transform = Object.prototype.hasOwnProperty.call(localTransforms, id)
      ? localTransforms[id]
      : IDENTITY;
    const local = localMatrix(transform, node.pivot);
    let result = local;
    if (node.parent !== null) result = multiply(resolve(node.parent), local);
    visiting.delete(id);
    world[id] = result;
    return result;
  };

  for (const node of nodes) resolve(node.id);
  return world;
}

export function transformPoint(matrix: Affine2D, point: Vec2): Vec2 {
  const [a, b, c, d, e, f] = matrix;
  return [a * point[0] + c * point[1] + e, b * point[0] + d * point[1] + f];
}

export const IDENTITY_AFFINE: Affine2D = IDENTITY_MATRIX;

const frame = (
  timeMs: number,
  translation: Vec2,
  rotation = 0,
  scale: Vec2 = [1, 1],
): AnimationKeyframe => ({ timeMs, translation, rotation, scale });

const sceneTrack = (keyframes: readonly AnimationKeyframe[]): AnimationTrack => ({
  node: "scene",
  channel: "secondary",
  keyframes,
});

/**
 * Small platform fallback motions for the existing posture state machine.
 * They move the full rendered skin; character-specific articulation remains data-driven.
 */
export const POSTURE_MOTIONS: Readonly<Record<string, AnimationClip>> = {
  idle: {
    durationMs: 2600,
    loop: true,
    tracks: [sceneTrack([frame(0, [0, 0]), frame(1300, [0, -1.5]), frame(2600, [0, 0])])],
  },
  working: {
    durationMs: 900,
    loop: true,
    tracks: [sceneTrack([frame(0, [0, 0]), frame(450, [0, -0.8]), frame(900, [0, 0])])],
  },
  waiting: {
    durationMs: 2200,
    loop: true,
    tracks: [sceneTrack([frame(0, [0, 0]), frame(1100, [0.5, 0]), frame(2200, [0, 0])])],
  },
  done: {
    durationMs: 520,
    loop: false,
    tracks: [sceneTrack([frame(0, [0, 0]), frame(180, [0, -7]), frame(520, [0, 0])])],
  },
  error: {
    durationMs: 420,
    loop: false,
    tracks: [
      sceneTrack([
        frame(0, [0, 0]),
        frame(100, [-3, 0], -0.012),
        frame(210, [3, 0], 0.012),
        frame(320, [-1, 0], 0),
        frame(420, [0, 0]),
      ]),
    ],
  },
  asleep: {
    durationMs: 3200,
    loop: true,
    tracks: [
      sceneTrack([
        frame(0, [0, 0], 0, [1, 1]),
        frame(1600, [0, 0], 0, [1.003, 0.997]),
        frame(3200, [0, 0], 0, [1, 1]),
      ]),
    ],
  },
};

export function motionForPosture(posture: string): AnimationClip {
  return Object.prototype.hasOwnProperty.call(POSTURE_MOTIONS, posture)
    ? POSTURE_MOTIONS[posture]
    : POSTURE_MOTIONS.idle;
}
