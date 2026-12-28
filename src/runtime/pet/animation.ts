/**
 * Character-owned animation data and evaluator for the Pet Canvas2D renderer.
 *
 * Rig nodes are character-specific. Art layers reference a node by id, but node
 * hierarchy never determines image ownership, draw order, or occlusion.
 */

export const PET_ANIMATION_CHANNELS = ["base", "secondary", "overlay"] as const;

export type PetAnimationChannel = (typeof PET_ANIMATION_CHANNELS)[number];

export interface PetRigNode {
  id: string;
  parent: string | null;
  /** Pivot in the skin's model coordinate space. */
  pivot: [number, number];
}

export interface PetAnimationKeyframe {
  /** Milliseconds from the beginning of the clip. */
  timeMs: number;
  x?: number;
  y?: number;
  /** Radians, applied clockwise in Canvas2D's coordinate system. */
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
}

export interface PetAnimationTrack {
  nodeId: string;
  keyframes: PetAnimationKeyframe[];
}

export interface PetAnimationClip {
  durationMs: number;
  loop: boolean;
  channels: Partial<Record<PetAnimationChannel, PetAnimationTrack[]>>;
}

/** Optional extension in model.json. Missing data keeps a skin static. */
export interface PetAnimationSet {
  nodes: PetRigNode[];
  clips: Record<string, PetAnimationClip>;
}

/** Canvas2D affine matrix: x'=a*x+c*y+e, y'=b*x+d*y+f. */
export type PetMatrix = [a: number, b: number, c: number, d: number, e: number, f: number];

export interface PetPose {
  /** World matrices in model coordinates, keyed by Rig node id. */
  world: ReadonlyMap<string, PetMatrix>;
}

export type PetAnimationValidation =
  | { ok: true; value: PetAnimationSet }
  | { ok: false; errors: string[] };

const IDENTITY_TRANSFORM = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
const IDENTITY_MATRIX: PetMatrix = [1, 0, 0, 1, 0, 0];
const MAX_CLIP_DURATION_MS = 300_000;
const MAX_RIG_NODES = 512;
const MAX_CLIPS = 256;
const MAX_TRACKS_PER_CLIP = 2_000;
const MAX_KEYFRAMES_PER_TRACK = 1_000;

type Transform = typeof IDENTITY_TRANSFORM;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readTransform(value: unknown, path: string, errors: string[]): PetAnimationKeyframe | null {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object`);
    return null;
  }

  const allowed = new Set(["timeMs", "x", "y", "rotation", "scaleX", "scaleY"]);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) errors.push(`${path}.${key} is not supported`);
  }

  if (!finite(value.timeMs)) errors.push(`${path}.timeMs must be finite`);
  const frame: PetAnimationKeyframe = { timeMs: finite(value.timeMs) ? value.timeMs : 0 };
  for (const key of ["x", "y", "rotation", "scaleX", "scaleY"] as const) {
    const field = value[key];
    if (field === undefined) continue;
    if (!finite(field)) {
      errors.push(`${path}.${key} must be finite`);
      continue;
    }
    if ((key === "scaleX" || key === "scaleY") && field <= 0) {
      errors.push(`${path}.${key} must be greater than zero`);
      continue;
    }
    frame[key] = field;
  }
  return frame;
}

/** Validate untrusted optional skin animation data once at load time. */
export function validatePetAnimationSet(input: unknown): PetAnimationValidation {
  const errors: string[] = [];
  if (!isRecord(input)) return { ok: false, errors: ["animation must be an object"] };

  const nodesInput = input.nodes;
  if (!Array.isArray(nodesInput)) return { ok: false, errors: ["animation.nodes must be an array"] };
  if (nodesInput.length > MAX_RIG_NODES) {
    return { ok: false, errors: [`animation.nodes exceeds ${MAX_RIG_NODES}`] };
  }
  const nodes: PetRigNode[] = [];
  const nodeIds = new Set<string>();

  nodesInput.forEach((entry, index) => {
    const path = `animation.nodes[${index}]`;
    if (!isRecord(entry)) {
      errors.push(`${path} must be an object`);
      return;
    }
    const { id, parent, pivot } = entry;
    if (typeof id !== "string" || id.trim() === "") {
      errors.push(`${path}.id must be a non-empty string`);
      return;
    }
    if (nodeIds.has(id)) errors.push(`${path}.id duplicates ${id}`);
    nodeIds.add(id);
    if (parent !== null && typeof parent !== "string") errors.push(`${path}.parent must be a string or null`);
    if (
      !Array.isArray(pivot) ||
      pivot.length !== 2 ||
      !finite(pivot[0]) ||
      !finite(pivot[1])
    ) {
      errors.push(`${path}.pivot must contain two finite model coordinates`);
      return;
    }
    nodes.push({ id, parent: typeof parent === "string" ? parent : null, pivot: [pivot[0], pivot[1]] });
  });

  for (const node of nodes) {
    if (node.parent !== null && !nodeIds.has(node.parent)) {
      errors.push(`animation node ${node.id} references missing parent ${node.parent}`);
    }
  }

  const parents = new Map(nodes.map((node) => [node.id, node.parent]));
  const settled = new Set<string>();
  const visiting = new Set<string>();
  const visit = (id: string): void => {
    if (settled.has(id)) return;
    if (visiting.has(id)) {
      errors.push(`animation Rig contains a parent cycle at ${id}`);
      return;
    }
    visiting.add(id);
    const parent = parents.get(id);
    if (parent !== null && parent !== undefined && parents.has(parent)) visit(parent);
    visiting.delete(id);
    settled.add(id);
  };
  for (const id of nodeIds) visit(id);

  if (!isRecord(input.clips) || Object.keys(input.clips).length === 0) {
    errors.push("animation.clips must contain at least one clip");
  }
  if (isRecord(input.clips) && Object.keys(input.clips).length > MAX_CLIPS) {
    errors.push(`animation.clips exceeds ${MAX_CLIPS}`);
  }

  const clips = Object.create(null) as Record<string, PetAnimationClip>;
  if (isRecord(input.clips)) {
    for (const [clipId, rawClip] of Object.entries(input.clips)) {
      const path = `animation.clips.${clipId}`;
      if (!clipId.trim()) errors.push(`${path} must have a non-empty id`);
      if (!isRecord(rawClip)) {
        errors.push(`${path} must be an object`);
        continue;
      }
      const { durationMs, loop, channels: rawChannels } = rawClip;
      if (!finite(durationMs) || durationMs <= 0 || durationMs > MAX_CLIP_DURATION_MS) {
        errors.push(`${path}.durationMs must be between 0 and ${MAX_CLIP_DURATION_MS}`);
      }
      if (typeof loop !== "boolean") errors.push(`${path}.loop must be boolean`);
      if (!isRecord(rawChannels)) {
        errors.push(`${path}.channels must be an object`);
        continue;
      }

      const channels: PetAnimationClip["channels"] = {};
      let trackCount = 0;
      for (const channel of Object.keys(rawChannels)) {
        if (!(PET_ANIMATION_CHANNELS as readonly string[]).includes(channel)) {
          errors.push(`${path}.channels.${channel} is not supported`);
          continue;
        }
        const rawTracks = rawChannels[channel];
        if (!Array.isArray(rawTracks)) {
          errors.push(`${path}.channels.${channel} must be an array`);
          continue;
        }
        const seenNodes = new Set<string>();
        const tracks: PetAnimationTrack[] = [];
        rawTracks.forEach((rawTrack, trackIndex) => {
          trackCount += 1;
          const trackPath = `${path}.channels.${channel}[${trackIndex}]`;
          if (!isRecord(rawTrack) || typeof rawTrack.nodeId !== "string") {
            errors.push(`${trackPath}.nodeId must be a string`);
            return;
          }
          if (!nodeIds.has(rawTrack.nodeId)) errors.push(`${trackPath} references missing node ${rawTrack.nodeId}`);
          if (seenNodes.has(rawTrack.nodeId)) errors.push(`${trackPath} duplicates node ${rawTrack.nodeId} in one channel`);
          seenNodes.add(rawTrack.nodeId);
          if (!Array.isArray(rawTrack.keyframes) || rawTrack.keyframes.length === 0) {
            errors.push(`${trackPath}.keyframes must be a non-empty array`);
            return;
          }
          if (rawTrack.keyframes.length > MAX_KEYFRAMES_PER_TRACK) {
            errors.push(`${trackPath}.keyframes exceeds ${MAX_KEYFRAMES_PER_TRACK}`);
          }
          const keyframes: PetAnimationKeyframe[] = [];
          rawTrack.keyframes.forEach((rawFrame, frameIndex) => {
            const frame = readTransform(rawFrame, `${trackPath}.keyframes[${frameIndex}]`, errors);
            if (!frame) return;
            if (frame.timeMs < 0 || (finite(durationMs) && frame.timeMs > durationMs)) {
              errors.push(`${trackPath}.keyframes[${frameIndex}].timeMs is outside the clip`);
            }
            const previous = keyframes[keyframes.length - 1];
            if (previous && frame.timeMs <= previous.timeMs) {
              errors.push(`${trackPath}.keyframes must be strictly time-ordered`);
            }
            keyframes.push(frame);
          });
          tracks.push({ nodeId: rawTrack.nodeId, keyframes });
        });
        channels[channel as PetAnimationChannel] = tracks;
      }
      if (trackCount > MAX_TRACKS_PER_CLIP) errors.push(`${path} exceeds ${MAX_TRACKS_PER_CLIP} tracks`);
      if (finite(durationMs) && typeof loop === "boolean") clips[clipId] = { durationMs, loop, channels };
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { nodes, clips } };
}

function transformAt(frame: PetAnimationKeyframe): Transform {
  return {
    x: frame.x ?? 0,
    y: frame.y ?? 0,
    rotation: frame.rotation ?? 0,
    scaleX: frame.scaleX ?? 1,
    scaleY: frame.scaleY ?? 1,
  };
}

function mix(a: Transform, b: Transform, amount: number): Transform {
  return {
    x: a.x + (b.x - a.x) * amount,
    y: a.y + (b.y - a.y) * amount,
    rotation: a.rotation + (b.rotation - a.rotation) * amount,
    scaleX: a.scaleX + (b.scaleX - a.scaleX) * amount,
    scaleY: a.scaleY + (b.scaleY - a.scaleY) * amount,
  };
}

function sampleBetween(left: PetAnimationKeyframe, right: PetAnimationKeyframe, timeMs: number): Transform {
  const amount = (timeMs - left.timeMs) / (right.timeMs - left.timeMs);
  return mix(transformAt(left), transformAt(right), amount);
}

function sampleTrack(
  track: PetAnimationTrack,
  timeMs: number,
  durationMs: number,
  loop: boolean,
): Transform {
  const frames = track.keyframes;
  if (frames.length === 1) return transformAt(frames[0]);

  if (loop) {
    const first = frames[0];
    const last = frames[frames.length - 1];

    // A loop is periodic even when a track does not declare frames at t=0 and
    // t=duration. Interpolate across that seam instead of holding both ends
    // and snapping back to the first keyframe when the clip wraps.
    if (timeMs < first.timeMs) {
      const previousCycleLast = { ...last, timeMs: last.timeMs - durationMs };
      return sampleBetween(previousCycleLast, first, timeMs);
    }
    if (timeMs > last.timeMs) {
      const nextCycleFirst = { ...first, timeMs: first.timeMs + durationMs };
      return sampleBetween(last, nextCycleFirst, timeMs);
    }
  }

  if (timeMs <= frames[0].timeMs) return transformAt(frames[0]);
  for (let index = 1; index < frames.length; index += 1) {
    const right = frames[index];
    if (timeMs > right.timeMs) continue;
    const left = frames[index - 1];
    return sampleBetween(left, right, timeMs);
  }
  return transformAt(frames[frames.length - 1]);
}

function composeChannels(clip: PetAnimationClip, timeMs: number): Map<string, Transform> {
  const result = new Map<string, Transform>();
  for (const channel of PET_ANIMATION_CHANNELS) {
    for (const track of clip.channels[channel] ?? []) {
      const contribution = sampleTrack(track, timeMs, clip.durationMs, clip.loop);
      const current = result.get(track.nodeId) ?? { ...IDENTITY_TRANSFORM };
      result.set(track.nodeId, {
        x: current.x + contribution.x,
        y: current.y + contribution.y,
        rotation: current.rotation + contribution.rotation,
        scaleX: current.scaleX * contribution.scaleX,
        scaleY: current.scaleY * contribution.scaleY,
      });
    }
  }
  return result;
}

function matrixFor(node: PetRigNode, transform: Transform): PetMatrix {
  const cosine = Math.cos(transform.rotation);
  const sine = Math.sin(transform.rotation);
  const a = cosine * transform.scaleX;
  const b = sine * transform.scaleX;
  const c = -sine * transform.scaleY;
  const d = cosine * transform.scaleY;
  const [pivotX, pivotY] = node.pivot;
  return [
    a,
    b,
    c,
    d,
    pivotX + transform.x - a * pivotX - c * pivotY,
    pivotY + transform.y - b * pivotX - d * pivotY,
  ];
}

function multiply(left: PetMatrix, right: PetMatrix): PetMatrix {
  const [a, b, c, d, e, f] = left;
  const [g, h, i, j, k, l] = right;
  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
}

/** Evaluate one clip into world matrices; tracks are pure data, with no clock or DOM dependency. */
export function evaluatePetAnimation(
  animation: PetAnimationSet,
  clipId: string,
  elapsedMs: number,
): PetPose | null {
  if (!Object.prototype.hasOwnProperty.call(animation.clips, clipId)) return null;
  const clip = animation.clips[clipId];
  if (!clip || !Number.isFinite(clip.durationMs) || clip.durationMs <= 0) return null;

  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const timeMs = clip.loop ? elapsed % clip.durationMs : Math.min(elapsed, clip.durationMs);
  const local = composeChannels(clip, timeMs);
  const nodes = new Map(animation.nodes.map((node) => [node.id, node]));
  const world = new Map<string, PetMatrix>();
  const visiting = new Set<string>();

  const resolve = (id: string): PetMatrix => {
    const cached = world.get(id);
    if (cached) return cached;
    const node = nodes.get(id);
    if (!node || visiting.has(id)) return IDENTITY_MATRIX;
    visiting.add(id);
    const own = matrixFor(node, local.get(id) ?? { ...IDENTITY_TRANSFORM });
    const parent = node.parent && nodes.has(node.parent) ? resolve(node.parent) : IDENTITY_MATRIX;
    const result = node.parent && nodes.has(node.parent) ? multiply(parent, own) : own;
    visiting.delete(id);
    world.set(id, result);
    return result;
  };

  for (const node of animation.nodes) resolve(node.id);
  return { world };
}
