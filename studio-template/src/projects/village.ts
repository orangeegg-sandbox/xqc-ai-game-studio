import { emptyPlan } from '../../projects/model.mjs';
import { api, uid, type Board, type Card, type Project, type Section } from './api';
import { villageSketch, paint } from './sketch';

// Use the same editable marks and backup import as any other project. One
// request creates an independent copy with all its images or nothing at all.
export async function createVillage(zh: boolean) {
  const say = (en: string, tc: string) => (zh ? tc : en);
  const name = say('Willowbank Village', '柳岸村');
  const plan = emptyPlan(name);
  const drawing = villageSketch(zh);
  const canvas = document.createElement('canvas');
  canvas.width = drawing.width;
  canvas.height = drawing.height;
  await document.fonts.ready;
  paint(canvas.getContext('2d')!, drawing.marks);
  const image = canvas.toDataURL('image/png').split(',')[1];
  const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const blob = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
  const board = (title: string, parent?: Board): Board => ({
    id: uid(),
    title,
    parent: parent?.id,
    kind: 'freeform',
    cards: [],
    edges: [],
  });
  const idea = (title: string, text: string, x = 0, y = 0): Card => ({
    id: uid(),
    title,
    text,
    kind: 'idea_card',
    x,
    y,
    width: 292,
    image: null,
    color: 'lilac',
  });
  const shared = (section: Section, x = 0, y = 0): Card => ({
    ...idea('', '', x, y),
    reference: section.id,
  });
  const world = board(say('World', '世界'));
  const valley = board(say('River valley', '河谷'), world);
  const village = board(say('Willowbank', '柳岸村'), valley);
  const market = board(say('Market', '市集'), village);
  const shrine = board(say('Hill shrine', '山上神社'), village);
  const landmark: Section = {
    id: uid(),
    title: say('The red gate', '朱紅鳥居'),
    text: say(
      'Frame the hilltop gate between two roofs so it stays visible from the bridge.',
      '讓山頂鳥居從兩座屋頂之間露出來，玩家過橋時仍能看見它。',
    ),
    object: {
      kind: 'location',
      asset: null,
      properties: [
        { name: say('Sightline', '視線起點'), value: say('Bridge', '木橋') },
        { name: say('Colour', '顏色'), value: say('Vermilion', '朱紅') },
      ],
    },
  };
  const plaza: Section = {
    id: uid(),
    title: say('Fountain square', '水池廣場'),
    text: say(
      'Use the sound of water to guide the player to a choice between the market and the shrine.',
      '用流水聲引導玩家來到廣場，在市集和神社之間選擇。',
    ),
    object: {
      kind: 'location',
      asset: null,
      properties: [
        { name: say('Width', '寬度'), value: '18 m' },
        { name: say('Exits', '出口'), value: '3' },
      ],
    },
  };
  plan.pitch = say('Explore a riverside village without a map marker.', '沒有地圖標記，靠地標探索河邊村莊。');
  plan.question = say(
    'Will a first-time visitor notice the shrine before reaching the market?',
    '初次到訪的玩家能否在進入市集前注意到神社？',
  );
  plan.core = say('Cross the bridge, find the square and choose a path.', '走過木橋，找到廣場，選擇路線。');
  plan.sections = [landmark, plaza];
  world.cards = [idea(say('Follow the river', '沿河探索'), plan.pitch), shared(landmark, 398)];
  world.edges = [{ id: uid(), from: world.cards[0].id, to: world.cards[1].id, label: say('Beacon', '地標') }];
  valley.cards = [idea(say('Wooden bridge', '木橋'), plan.core), shared(plaza, 392)];
  valley.edges = [
    { id: uid(), from: valley.cards[0].id, to: valley.cards[1].id, label: say('Enter', '進村') },
  ];
  village.status = 'doing';
  const start: Card = {
    ...idea(
      name,
      say(
        'Sketch the walk from the bridge. Where should the player pause to look up?',
        '畫出玩家過橋後的路線。在哪裏停下來，才會抬頭看見鳥居？',
      ),
      0,
      48,
    ),
    width: 368,
    status: 'discuss',
    attachments: [{ id: uid(), title: say('Arrival study', '進村構圖'), blob, drawing }],
    comments: [{ id: uid(), created: Date.now(), author: 'user', resolved: false, text: plan.question }],
  };
  const gate: Card = { ...shared(landmark, -402, 0), status: 'doing' };
  const reminder: Card = {
    ...idea(
      '',
      say('Try the walk with all quest markers hidden.', '關掉所有任務標記，再試走一次。'),
      -402,
      264,
    ),
    kind: 'sticky_note',
    color: 'rose',
  };
  village.cards = [start, gate, reminder];
  village.sections = [landmark.id];
  village.edges = [
    { id: uid(), from: gate.id, to: start.id, label: say('Frame', '構圖') },
    { id: uid(), from: reminder.id, to: start.id, label: say('Test', '試玩') },
  ];
  market.cards = [
    shared(plaza),
    idea(
      say('First stall', '第一個攤位'),
      say('Place the fruit cart away from the main sightline.', '把水果車放在主視線以外。'),
      398,
    ),
  ];
  market.edges = [{ id: uid(), from: market.cards[0].id, to: market.cards[1].id }];
  shrine.cards = [
    shared(landmark),
    idea(
      say('View back', '回望'),
      say(
        'From the gate, check that the way back to the bridge is clear.',
        '站在鳥居前，試試能否看清通往木橋的回程路線。',
      ),
      398,
    ),
  ];
  shrine.edges = [{ id: uid(), from: shrine.cards[0].id, to: shrine.cards[1].id }];
  plan.boards = [village, world, valley, market, shrine];
  return api<Project>('import', { format: 'studio-backup-v1', plan, images: { [blob]: image } });
}
