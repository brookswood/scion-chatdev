import type { DepartmentId } from '../types/office';

export const WORLD_WIDTH = 1320;
export const WORLD_HEIGHT = 780;

export interface Point {
  x: number;
  y: number;
}

export interface DeskSlot {
  id: string;
  x: number;
  y: number; // chair/avatar anchor
  deskX: number;
  deskY: number;
  facing: 'up' | 'down';
}

export interface RoomDef {
  id: DepartmentId;
  label: string;
  subtitle: string;
  accent: string;
  floorPrimary: string;
  floorSecondary: string;
  floorPattern: 'wood' | 'tile' | 'carpet';
  x: number;
  y: number;
  w: number;
  h: number;
  door: Point;
  slots: DeskSlot[];
  props: Array<
    | { kind: 'whiteboard'; x: number; y: number; w: number; h: number }
    | { kind: 'plant'; x: number; y: number }
    | { kind: 'sofa'; x: number; y: number; w: number; h: number }
    | { kind: 'espresso'; x: number; y: number }
    | { kind: 'server_rack'; x: number; y: number }
    | { kind: 'pinboard'; x: number; y: number; w: number; h: number }
    | { kind: 'coffee_table'; x: number; y: number; w: number; h: number }
  >;
}

export const HALLWAY_Y = 390;

export const ROOMS: RoomDef[] = [
  {
    id: 'strategy',
    label: 'PRODUCT & STRATEGY',
    subtitle: 'PM · Orchestrator · Intake',
    accent: '#f59e0b',
    floorPrimary: '#24201c',
    floorSecondary: '#2a2520',
    floorPattern: 'wood',
    x: 40,
    y: 44,
    w: 390,
    h: 300,
    door: { x: 235, y: 344 },
    slots: [
      { id: 'strat-1', x: 135, y: 175, deskX: 95, deskY: 112, facing: 'up' },
      { id: 'strat-2', x: 265, y: 175, deskX: 225, deskY: 112, facing: 'up' },
      { id: 'strat-3', x: 135, y: 278, deskX: 95, deskY: 224, facing: 'up' },
      { id: 'strat-4', x: 265, y: 278, deskX: 225, deskY: 224, facing: 'up' },
    ],
    props: [
      { kind: 'whiteboard', x: 105, y: 86, w: 180, h: 14 },
      { kind: 'plant', x: 396, y: 102 },
      { kind: 'plant', x: 68, y: 318 },
    ],
  },
  {
    id: 'design',
    label: 'DESIGN & UX STUDIO',
    subtitle: 'UX · Product Design · A11y',
    accent: '#ec4899',
    floorPrimary: '#221d28',
    floorSecondary: '#282230',
    floorPattern: 'wood',
    x: 460,
    y: 44,
    w: 400,
    h: 300,
    door: { x: 660, y: 344 },
    slots: [
      { id: 'des-1', x: 560, y: 175, deskX: 520, deskY: 112, facing: 'up' },
      { id: 'des-2', x: 710, y: 175, deskX: 670, deskY: 112, facing: 'up' },
      { id: 'des-3', x: 560, y: 278, deskX: 520, deskY: 224, facing: 'up' },
      { id: 'des-4', x: 710, y: 278, deskX: 670, deskY: 224, facing: 'up' },
    ],
    props: [
      { kind: 'pinboard', x: 540, y: 86, w: 220, h: 14 },
      { kind: 'plant', x: 828, y: 102 },
      { kind: 'plant', x: 488, y: 318 },
    ],
  },
  {
    id: 'architecture',
    label: 'ARCHITECTURE LAB',
    subtitle: 'Systems · Tech Lead',
    accent: '#6366f1',
    floorPrimary: '#1a1f2e',
    floorSecondary: '#202638',
    floorPattern: 'tile',
    x: 890,
    y: 44,
    w: 390,
    h: 300,
    door: { x: 1085, y: 344 },
    slots: [
      { id: 'arch-1', x: 990, y: 175, deskX: 950, deskY: 112, facing: 'up' },
      { id: 'arch-2', x: 1140, y: 175, deskX: 1100, deskY: 112, facing: 'up' },
      { id: 'arch-3', x: 990, y: 278, deskX: 950, deskY: 224, facing: 'up' },
      { id: 'arch-4', x: 1140, y: 278, deskX: 1100, deskY: 224, facing: 'up' },
    ],
    props: [
      { kind: 'whiteboard', x: 960, y: 86, w: 210, h: 14 },
      { kind: 'server_rack', x: 1244, y: 112 },
      { kind: 'plant', x: 920, y: 318 },
    ],
  },
  {
    id: 'engineering',
    label: 'ENGINEERING FLOOR',
    subtitle: 'Developer · Frontend · Mobile · Workers',
    accent: '#3b82f6',
    floorPrimary: '#192230',
    floorSecondary: '#1e293b',
    floorPattern: 'tile',
    x: 40,
    y: 436,
    w: 500,
    h: 300,
    door: { x: 290, y: 436 },
    slots: [
      { id: 'eng-1', x: 135, y: 560, deskX: 95, deskY: 498, facing: 'up' },
      { id: 'eng-2', x: 280, y: 560, deskX: 240, deskY: 498, facing: 'up' },
      { id: 'eng-3', x: 425, y: 560, deskX: 385, deskY: 498, facing: 'up' },
      { id: 'eng-4', x: 135, y: 672, deskX: 95, deskY: 614, facing: 'up' },
      { id: 'eng-5', x: 280, y: 672, deskX: 240, deskY: 614, facing: 'up' },
      { id: 'eng-6', x: 425, y: 672, deskX: 385, deskY: 614, facing: 'up' },
    ],
    props: [
      { kind: 'server_rack', x: 506, y: 510 },
      { kind: 'server_rack', x: 506, y: 578 },
      { kind: 'plant', x: 68, y: 500 },
    ],
  },
  {
    id: 'qa_release',
    label: 'QA, SECURITY & RELEASE',
    subtitle: 'Verification · Privacy · Docs',
    accent: '#10b981',
    floorPrimary: '#172524',
    floorSecondary: '#1d2f2d',
    floorPattern: 'tile',
    x: 570,
    y: 436,
    w: 350,
    h: 300,
    door: { x: 745, y: 436 },
    slots: [
      { id: 'qa-1', x: 665, y: 560, deskX: 625, deskY: 498, facing: 'up' },
      { id: 'qa-2', x: 815, y: 560, deskX: 775, deskY: 498, facing: 'up' },
      { id: 'qa-3', x: 665, y: 672, deskX: 625, deskY: 614, facing: 'up' },
      { id: 'qa-4', x: 815, y: 672, deskX: 775, deskY: 614, facing: 'up' },
    ],
    props: [
      { kind: 'whiteboard', x: 645, y: 716, w: 190, h: 12 },
      { kind: 'plant', x: 892, y: 500 },
    ],
  },
  {
    id: 'lounge',
    label: 'BREAK ROOM & LOUNGE',
    subtitle: 'Standby · Completed · Espresso',
    accent: '#94a3b8',
    floorPrimary: '#241e22',
    floorSecondary: '#2b2429',
    floorPattern: 'carpet',
    x: 950,
    y: 436,
    w: 330,
    h: 300,
    door: { x: 1115, y: 436 },
    slots: [
      { id: 'lng-1', x: 1020, y: 550, deskX: 0, deskY: 0, facing: 'down' },
      { id: 'lng-2', x: 1090, y: 550, deskX: 0, deskY: 0, facing: 'down' },
      { id: 'lng-3', x: 1165, y: 550, deskX: 0, deskY: 0, facing: 'down' },
      { id: 'lng-4', x: 1232, y: 568, deskX: 0, deskY: 0, facing: 'down' },
      { id: 'lng-5', x: 1020, y: 656, deskX: 0, deskY: 0, facing: 'up' },
      { id: 'lng-6', x: 1095, y: 656, deskX: 0, deskY: 0, facing: 'up' },
      { id: 'lng-7', x: 1170, y: 656, deskX: 0, deskY: 0, facing: 'up' },
      { id: 'lng-8', x: 1236, y: 656, deskX: 0, deskY: 0, facing: 'up' },
    ],
    props: [
      { kind: 'espresso', x: 1200, y: 482 },
      { kind: 'sofa', x: 984, y: 492, w: 170, h: 34 },
      { kind: 'coffee_table', x: 1028, y: 586, w: 100, h: 36 },
      { kind: 'plant', x: 980, y: 702 },
      { kind: 'plant', x: 1246, y: 702 },
    ],
  },
];

export const ROOM_BY_ID: Record<DepartmentId, RoomDef> = ROOMS.reduce(
  (acc, room) => {
    acc[room.id] = room;
    return acc;
  },
  {} as Record<DepartmentId, RoomDef>
);

export function buildWalkWaypoints(
  _from: Point,
  fromRoom: DepartmentId,
  to: Point,
  toRoom: DepartmentId
): Point[] {
  if (fromRoom === toRoom) {
    return [to];
  }
  const srcDoor = ROOM_BY_ID[fromRoom].door;
  const dstDoor = ROOM_BY_ID[toRoom].door;
  return [
    { x: srcDoor.x, y: srcDoor.y },
    { x: srcDoor.x, y: HALLWAY_Y },
    { x: dstDoor.x, y: HALLWAY_Y },
    { x: dstDoor.x, y: dstDoor.y },
    to,
  ];
}
