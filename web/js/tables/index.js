// Table registry (pure, no DOM).

import { LANTERN_TABLE, buildLanternGeo, createLanternState, stepLanternTable, onLanternEvent } from './lantern.js';
import { TIDE_TABLE, buildTideGeo, createTideState, stepTideTable, onTideEvent } from './tide.js';
import { ATLAS_TABLE, buildAtlasGeo, createAtlasState, stepAtlasTable, onAtlasEvent, CONSTELLATIONS } from './atlas.js';
import { ALICE_TABLE, buildAliceGeo, createAliceState, initAliceWorld, stepAliceTable, onAliceEvent } from './alice.js';
import { MOBY_TABLE, buildMobyGeo, createMobyState, stepMobyTable, onMobyEvent } from './moby.js';
import { EIGHTY_TABLE, buildEightyGeo, createEightyState, initEightyWorld, stepEightyTable, onEightyEvent } from './eighty.js';

export const TABLES = Object.freeze({
  lantern: {
    def: LANTERN_TABLE,
    buildGeo: buildLanternGeo,
    createState: createLanternState,
    step: stepLanternTable,
    onEvent: onLanternEvent,
  },
  tide: {
    def: TIDE_TABLE,
    buildGeo: buildTideGeo,
    createState: createTideState,
    step: stepTideTable,
    onEvent: onTideEvent,
  },
  atlas: {
    def: ATLAS_TABLE,
    buildGeo: buildAtlasGeo,
    createState: createAtlasState,
    step: stepAtlasTable,
    onEvent: onAtlasEvent,
  },
  alice: {
    def: ALICE_TABLE,
    buildGeo: buildAliceGeo,
    createState: createAliceState,
    init: initAliceWorld,
    step: stepAliceTable,
    onEvent: onAliceEvent,
  },
  moby: {
    def: MOBY_TABLE,
    buildGeo: buildMobyGeo,
    createState: createMobyState,
    step: stepMobyTable,
    onEvent: onMobyEvent,
  },
  eighty: {
    def: EIGHTY_TABLE,
    buildGeo: buildEightyGeo,
    createState: createEightyState,
    init: initEightyWorld,
    step: stepEightyTable,
    onEvent: onEightyEvent,
  },
});

export const TABLE_IDS = Object.freeze(['lantern', 'tide', 'atlas', 'alice', 'moby', 'eighty']);
export const TABLE_LIST = Object.freeze(TABLE_IDS.map((id) => TABLES[id].def));

export function getTable(id) {
  return TABLES[id] || TABLES.lantern;
}

export { CONSTELLATIONS };
