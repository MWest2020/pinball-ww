// Table registry (pure, no DOM).

import { LANTERN_TABLE, buildLanternGeo, createLanternState, stepLanternTable, onLanternEvent } from './lantern.js';
import { TIDE_TABLE, buildTideGeo, createTideState, stepTideTable, onTideEvent } from './tide.js';
import { ATLAS_TABLE, buildAtlasGeo, createAtlasState, stepAtlasTable, onAtlasEvent, CONSTELLATIONS } from './atlas.js';
import { ALICE_TABLE, buildAliceGeo, createAliceState, stepAliceTable, onAliceEvent } from './alice.js';
import { MOBY_TABLE, buildMobyGeo, createMobyState, stepMobyTable, onMobyEvent } from './moby.js';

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
});

export const TABLE_IDS = Object.freeze(['lantern', 'tide', 'atlas', 'alice', 'moby']);
export const TABLE_LIST = Object.freeze(TABLE_IDS.map((id) => TABLES[id].def));

export function getTable(id) {
  return TABLES[id] || TABLES.lantern;
}

export { CONSTELLATIONS };
