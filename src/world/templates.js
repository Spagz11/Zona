// Hand-designed building templates.
//
// Legend:
//   W wall   G window   D door   . main floor   , secondary floor (tiles)
//   space = not part of the building (left untouched)
//   Any other character is furniture (see FURNITURE in tiles.js)
//
// Each building's roof covers its full rectangle and fades away when you walk inside.

import { G, WS } from './tiles.js';

export const TEMPLATES = {
  // Small wooden village house ("izba")
  izba: {
    wall: WS.WOOD, floor: G.FLOOR_WOOD, floor2: G.FLOOR_TILE,
    roofs: ['metal_rust', 'metal_green', 'shingle'],
    rows: [
      'WWGGWWWGGW',
      'WRKCkW.A.W',
      'W....W..BW',
      'GT.h.D..bG',
      'WTh..WWDWW',
      'Wrr..Wt,uW',
      'WWWDWWWWWW',
    ],
  },

  // Brick house with living room, kitchen, bedroom and bathroom
  brickHouse: {
    wall: WS.BRICK, floor: G.FLOOR_WOOD, floor2: G.FLOOR_LINO,
    roofs: ['slate', 'metal_rust', 'shingle'],
    rows: [
      'WWGGWWWWGGWW',
      'WFF..vWnA..W',
      'W.rr..W....G',
      'G.rr..D..BbW',
      'W.....WWWWWW',
      'W.....D,,K,W',
      'WWWWWDW,T,RW',
      'Wt,uW.W,Th,G',
      'W,,,D.WCkCyW',
      'WWWWWDWWWWWW',
    ],
  },

  // Village shop ("Produkty") with storeroom
  shop: {
    wall: WS.PLASTER, floor: G.FLOOR_LINO, floor2: G.FLOOR_CONCRETE,
    roofs: ['flat'],
    rows: [
      'WWGGGWWGGGWWWW',
      'WS.S.S.S..W,xW',
      'WS.S.S.S..W,oW',
      'WS.S.S.S..D,,W',
      'W.........W,xW',
      'WCCC......WWWW',
      'W.........yA.W',
      'WWWDDWWWWWWWWW',
    ],
  },

  // Large wooden barn
  barn: {
    wall: WS.WOOD, floor: G.FLOOR_CONCRETE, floor2: G.FLOOR_CONCRETE,
    roofs: ['metal_rust', 'metal_green'],
    rows: [
      'WWWWWWWWWWWW',
      'W.HH....HH.W',
      'W.HH.......W',
      'W..........W',
      'G....xx....G',
      'W....xo..w.W',
      'W........w.W',
      'WHH........W',
      'WWWWDDDDWWWW',
    ],
  },

  // Garden shed / garage
  shed: {
    wall: WS.WOOD, floor: G.FLOOR_CONCRETE, floor2: G.FLOOR_CONCRETE,
    roofs: ['metal_rust', 'metal_green'],
    rows: [
      'WWWWWW',
      'Wwwo.W',
      'W...xW',
      'WWDWWW',
    ],
  },

  // Two-room plaster cottage
  cottage: {
    wall: WS.PLASTER, floor: G.FLOOR_WOOD, floor2: G.FLOOR_TILE,
    roofs: ['metal_green', 'slate', 'metal_rust'],
    rows: [
      'WWGGWWWGGWW',
      'WKCk.W.A.BW',
      'W....W...bW',
      'G.T..D...nW',
      'W.Th.W..rrG',
      'Wy...W.,,tW',
      'WWWDWWWWWWW',
    ],
  },

  // Small rural police post (brick, flat roof)
  policePost: {
    wall: WS.PANEL, floor: G.FLOOR_LINO, floor2: G.FLOOR_TILE,
    roofs: ['flat'],
    rows: [
      'WWGGWWWGGWWW',
      'WLL.WwT...AW',
      'W...D.h...AW',
      'WWWWW.....yG',
      'Wt,,D...T..W',
      'Wk,,W..hT..W',
      'WWWWWWWDWWWW',
    ],
  },
};

// Sanity check so a typo in a template is caught straight away
for (const [name, t] of Object.entries(TEMPLATES)) {
  const w = t.rows[0].length;
  t.rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`Template ${name} row ${i} has length ${r.length}, expected ${w}`);
  });
  t.w = w; t.h = t.rows.length;
}

// Small hunter's shack found alone in the woods
TEMPLATES.shack = {
  wall: 0, floor: 5, floor2: 7,
  roofs: ['metal_rust', 'shingle'],
  rows: [
    'WWGWW',
    'WB.KW',
    'Wb.xW',
    'WT.oW',
    'WWDWW',
  ],
};
TEMPLATES.shack.w = 5; TEMPLATES.shack.h = 5;

// Military camp: canvas tent with cots and ammo crates
TEMPLATES.tent = {
  wall: 4, floor: 7, floor2: 7,
  roofs: ['canvas'],
  rows: [
    'WWWWWWW',
    'WBb.LxW',
    'W.....W',
    'WBb.xoW',
    'WWWDWWW',
  ],
};
TEMPLATES.tent.w = 7; TEMPLATES.tent.h = 5;

// Guard hut at the checkpoint
TEMPLATES.guardHut = {
  wall: 3, floor: 7, floor2: 7,
  roofs: ['flat'],
  rows: [
    'WGGW',
    'GTLW',
    'W.hG',
    'WDWW',
  ],
};
TEMPLATES.guardHut.w = 4; TEMPLATES.guardHut.h = 4;

// ---- More civilian buildings ------------------------------------------------
const add = (name, def) => {
  def.w = def.rows[0].length; def.h = def.rows.length;
  def.rows.forEach((r, i) => { if (r.length !== def.w) throw new Error(`Template ${name} row ${i}`); });
  TEMPLATES[name] = def;
};

// Little wooden summer house
add('dacha', { wall: 0, floor: 5, floor2: 5, roofs: ['metal_rust', 'metal_green', 'shingle'], rows: [
  'WWGWGWW',
  'WB..A.W',
  'Wb.Th.G',
  'G..T..W',
  'Wy....W',
  'WWWDWWW',
] });

// Bigger farmhouse with kitchen, living room, hallway and bathroom
add('farmhouse', { wall: 0, floor: 5, floor2: 6, roofs: ['metal_rust', 'slate', 'shingle'], rows: [
  'WWGGWWWWGGWWW',
  'WRKCkW.A..BbW',
  'W....W......G',
  'GT...D..rr..W',
  'WTh..W..rr.vW',
  'W....WWWDWWWW',
  'W....D...D,tW',
  'WWWDWWWWWWWWW',
] });

// Long single-storey workers' barrack split into flats
add('barak', { wall: 2, floor: 8, floor2: 6, roofs: ['slate', 'metal_green', 'metal_rust'], rows: [
  'WWGGWWGGWWWGGWWGGW',
  'WBb.WA.BbWKC.WBb.W',
  'W..hW..T.Wk..W.T.W',
  'W...W....W...W...W',
  'WWDWWWWDWWWDWWWDWW',
  'W................W',
  'WWDWWWDWWWWWWWDWWW',
  'Wt,uW..F.v..W..LLW',
  'WWWWWWWWDWWWWWWWWW',
] });

// Collective farm office
add('kolkhozOffice', { wall: 2, floor: 8, floor2: 7, roofs: ['flat'], rows: [
  'WWGGWGGWGGWGGW',
  'WT.hWnn.WT.h.W',
  'WT..W...WT...W',
  'W...D...D....W',
  'WWWWW...WWWWWW',
  'GL..D...D.CC.G',
  'WL..W...W.h..W',
  'WWWWWWDWWWWWWW',
] });

// Row of lock-up garages
add('garages', { wall: 3, floor: 7, floor2: 7, roofs: ['flat'], rows: [
  'WWWWWWWWWWWWWWW',
  'Wwwo.WxxS.Ww.oW',
  'W....W....W...W',
  'W....W....W...W',
  'W....W....W...W',
  'WDDDDWDDDDWDDDW',
] });

// ---- Military ------------------------------------------------------------------
add('barracks', { wall: 3, floor: 7, floor2: 7, roofs: ['metal_green', 'flat'], rows: [
  'WWGGWWGGWWWWGGWWGGWW',
  'WBbLBbLBbL.BbLBbLBbW',
  'W..................W',
  'W..TT......TT..yy..W',
  'W..hh......hh......W',
  'W..................W',
  'WBbLBbLBb..BbLBbLBbW',
  'WWWWWWWWWDWWWWWWWWWW',
] });

add('hq', { wall: 1, floor: 8, floor2: 7, roofs: ['flat'], rows: [
  'WWGGWWWWWWGGWW',
  'WnnA.WTTTT.nnW',
  'WT.h.W.hhhh..W',
  'WT...W.......G',
  'W....D.......W',
  'WWWDWWWWWDWWWW',
  'W............W',
  'GLL..WSS..T.hG',
  'WLL..D......xW',
  'WWWWWWWDWWWWWW',
] });

add('messHall', { wall: 2, floor: 6, floor2: 6, roofs: ['flat', 'metal_green'], rows: [
  'WWGGWWGGWWGGWWWW',
  'W.TTTT..TTTT.WRW',
  'W.hhhh..hhhh.WKW',
  'W............D.W',
  'W.hhhh..hhhh.WCW',
  'W.TTTT..TTTT.WkW',
  'W.hhhh..hhhh.WCW',
  'W............W.W',
  'G............WoW',
  'WWWWWWDDWWWWWWWW',
] });

add('hangar', { wall: 5, floor: 7, floor2: 7, roofs: ['metal_green', 'metal_rust'], rows: [
  'WWWWWWWWWWWWWWWWWWWW',
  'Wxx..............wwW',
  'Wxo..............w.W',
  'W..................W',
  'W..................W',
  'W..................W',
  'W..................W',
  'W..................W',
  'W..................W',
  'W..................W',
  'W..................W',
  'Woo..............xxW',
  'Wo...............xSW',
  'WWWWDDDDDDDDDDDDWWWW',
] });

add('warehouse', { wall: 3, floor: 7, floor2: 7, roofs: ['metal_rust', 'flat'], rows: [
  'WWWWWWWWWWWWWW',
  'WSSSS..SSSS.xW',
  'W...........xW',
  'WSSSS..SSSS..W',
  'W............W',
  'WSSSS..SSSS.xW',
  'W...........xW',
  'Wxx.........oW',
  'Wxx.....w...oW',
  'WWWWDDDWWWWWWW',
] });

add('medTent', { wall: 4, floor: 7, floor2: 7, roofs: ['canvas'], rows: [
  'WWWWWWWW',
  'WBb.BbLW',
  'W......W',
  'WBb.TT.W',
  'W..h...W',
  'WWWDWWWW',
] });

// ---- Bigger map: public buildings, port, airfield and more (storeys > 1 get upper floors on the outside) ----
add('church', { wall: 2, floor: 6, floor2: 5, roofs: ['metal_green'], storeys: 2, special: 'church', rows: [
  'WWWWWGGWWWWW',
  'W....nn....W',
  'W..........W',
  'G..........G',
  'W.hh....hh.W',
  'W.hh....hh.W',
  'G.hh....hh.G',
  'W.hh....hh.W',
  'W.hh....hh.W',
  'G..........G',
  'W..........W',
  'WWWW....WWWW',
  'W..W....WA.W',
  'W..D....D..W',
  'WWWWWDDWWWWW',
] });
add('chapel', { wall: 0, floor: 5, floor2: 5, roofs: ['metal_green'], storeys: 1, special: 'chapel', rows: [
  'WWWGWWW',
  'W..n..W',
  'G.....G',
  'W.h.h.W',
  'W.h.h.W',
  'WWWDWWW',
] });
add('hospital', { wall: 2, floor: 6, floor2: 8, roofs: ['flat'], storeys: 3, rows: [
  'WWGGWWGGWWGGWWGGWWGGWWGGWWGGWW',
  'WBb.BbWBb.BbWLL.TTWuuW,,,,,,yW',
  'W.....W.....W.....W,,W,,TT,,,W',
  'WBb.BbWBb.BbWh....W,tW,,TT,,,G',
  'W.....W.....W.....W,,W,,,,,,LW',
  'WWWDWWWWWDWWWWWDWWWDWWWWWDWWWW',
  'W............................W',
  'D............................D',
  'W............................W',
  'WWWDWWWWWDWWWWWDWWWWWDWWWWDWWW',
  'W.....W.....WCC..kW.T.hWnn...W',
  'WBb.BbWBb.BbW....RW.T..W.T.h.W',
  'W.....W.....W....hW.h..WT....G',
  'WBb.BbWBb.BbWS..S.WL...W..LL.W',
  'WWGGWWGGWWGGWWGGWWGGWWWWGGWWWW',
] });
add('school', { wall: 2, floor: 5, floor2: 8, roofs: ['flat', 'metal_green'], storeys: 2, rows: [
  'WWGGGWWGGGWWWWGGGWWGGGWW',
  'WT.T.T.T.WnWWT.T.T.T.T.W',
  'Wh.h.h.h.W.Wh.h.h.h.h..W',
  'WT.T.T.T.W.WT.T.T.T.T..W',
  'Wh.h.h.h.W.Wh.h.h.h.h..G',
  'W......T.W.W.......T...W',
  'WWWWDWWWWW.WWWWWWDWWWWWW',
  'D......................D',
  'WWWWDWWWWWWWWWWDWWWWWWWW',
  'W,,tW..CC..hT..W.LL.AnnW',
  'W,,tW......hT..W.......G',
  'WWWWWWWGGWWWWWWWWWGGWWWW',
] });
add('apartment', { wall: 3, floor: 5, floor2: 6, roofs: ['flat'], storeys: 5, rows: [
  'WWGGWWGGWWWGGWWGGWWWGGWWGGWWWGGWWGGW',
  'WBb.WA.BbW.WBb.WA.BbW.WBb.WA.BbW...W',
  'W...W....W.W...W....W.W...W....W...W',
  'W...D....W.W...D....W.W...D....W...W',
  'WWDWWWWDWW.WWDWWWWDWW.WWDWWWWDWW...W',
  'W......F.D.D......F.D.D......F.D...W',
  'WKC.v....W.WKC.v....W.WKC.v....W...W',
  'WWWWWWWWWW.WWWWWWWWWW.WWWWWWWWWW...W',
  'W,,tW,,uWW.W,,tW,,uWW.W,,tW,,uWW...W',
  'WWWWWWWWWWDWWWWWWWWWWDWWWWWWWWWWWDWW',
] });
add('postOffice', { wall: 2, floor: 8, floor2: 7, roofs: ['slate', 'metal_green'], storeys: 1, rows: [
  'WWGGWWGGWWWW',
  'W.CCCC..W.xW',
  'W.......D.xW',
  'G.......WWWW',
  'W.T.h...WS.W',
  'W.......D..W',
  'WWWDDWWWWWWW',
] });
add('fireStation', { wall: 1, floor: 7, floor2: 8, roofs: ['flat'], storeys: 2, rows: [
  'WWWWWWWWWWWWWGGWWW',
  'W.......W.LLLL...W',
  'W.......W........G',
  'W.......D...T.h..W',
  'W.......W...T.h..W',
  'W.......WWWDWWWWWW',
  'Wo......W,,tW..BbW',
  'Wo......W,,,D....W',
  'WWDDDDWWWWWWWWDWWW',
] });
add('gasKiosk', { wall: 2, floor: 8, floor2: 7, roofs: ['flat'], storeys: 1, rows: [
  'WWGGGWWW',
  'WS.S.WxW',
  'W....D.W',
  'WCC..WoW',
  'WWDWWWWW',
] });
add('cowshed', { wall: 1, floor: 7, floor2: 7, roofs: ['metal_rust', 'slate'], storeys: 1, rows: [
  'WWGWWGWWGWWGWWGWWGWWGWWGWWW',
  'WHH....HH....HH....HH...HHW',
  'W.........................W',
  'D.........................D',
  'W.........................W',
  'WHH....HH....HH....HH..oowW',
  'WWGWWGWWGWWGWWGWWGWWGWWGWWW',
] });
add('portOffice', { wall: 2, floor: 8, floor2: 6, roofs: ['flat'], storeys: 2, rows: [
  'WWGGWWGGWWGGWW',
  'WT.h.WnnA.T.hW',
  'WT...W......yW',
  'W....D......LG',
  'WWDWWWWWDWWWWW',
  'W............D',
  'W,,tWS.SWCC..W',
  'WWWWWWWWWWWGGW',
] });
add('bigWarehouse', { wall: 5, floor: 7, floor2: 7, roofs: ['metal_rust', 'metal_green'], storeys: 2, rows: [
  'WWWWWWWWWWWWWWWWWWWWWWWW',
  'WxxSSSS....SSSS....xxooW',
  'Wxx....................W',
  'W..SSSS....SSSS....SS..W',
  'W......................W',
  'D......................D',
  'D......................D',
  'W..SSSS....SSSS....SS..W',
  'W......................W',
  'Wxx....xx......ww....xxW',
  'WxxooWWW...............W',
  'W..LLW,D.....xx......ooW',
  'WWWWWWWWWDDDDWWWWDDDDWWW',
] });
add('terminal', { wall: 2, floor: 6, floor2: 8, roofs: ['flat'], storeys: 2, rows: [
  'WWGGGGWWGGGGWWGGGGWWGGGGWW',
  'W.hhhh..hhhh..hhhh..CCC.LW',
  'W.......................LW',
  'D........................D',
  'W.hhhh..hhhh..hhhh......SW',
  'W.......................SW',
  'WWWDWWWWWWDWWWWWWWDWWWWWWW',
  'WT.hWnn.TWLLW,,tW,,tW.xx.W',
  'WT..W...hW..W,,,W,,,D.xo.W',
  'WWGGWWGGWWWWWWWWWWWWWWWWWW',
] });
add('controlTower', { wall: 3, floor: 8, floor2: 7, roofs: ['flat'], storeys: 4, special: 'tower', rows: [
  'WWGGWWW',
  'WT.h.LW',
  'G.....G',
  'WnT.h.W',
  'WWWDWWW',
] });
add('sawmill', { wall: 0, floor: 7, floor2: 7, roofs: ['metal_rust'], storeys: 1, rows: [
  'WWWWWWWWWWWWWWWWWWWW',
  'Www...xx....HH...wwW',
  'W..................W',
  'D..................D',
  'W..................W',
  'Wxx....ww....xx..ooW',
  'WWWGWWWWWDWWWWWGWWWW',
] });
add('canteen', { wall: 2, floor: 6, floor2: 6, roofs: ['flat', 'slate'], storeys: 1, rows: [
  'WWGGWWGGWWGGWW',
  'W.TT..TT..WKRW',
  'W.hh..hh..WC.W',
  'G.........D.kW',
  'W.TT..TT..WCCW',
  'W.hh..hh..W.oW',
  'WWWDWWWWWWWWWW',
] });
add('huntLodge', { wall: 0, floor: 5, floor2: 5, roofs: ['metal_rust', 'shingle'], storeys: 1, rows: [
  'WWGWWWGWW',
  'WBb.WK.oW',
  'W...D...W',
  'WBb.WT.hW',
  'WA..W.T.G',
  'WWWWWDWWW',
] });

// Field hospital: a big white tent with rows of beds (red crosses outside)
add('fieldHospital', { wall: 6, floor: 7, floor2: 7, roofs: ['canvas_white'], storeys: 1, special: 'redcross', rows: [
  'WWWWWWWWWWWW',
  'WBb......BbW',
  'W..........W',
  'WBb..TT..BbW',
  'W....hh....W',
  'WBb......BbW',
  'W..........W',
  'WBb..LL..BbW',
  'W..........W',
  'WBb......BbW',
  'W..x....x..W',
  'WWWWWDDWWWWW',
] });
