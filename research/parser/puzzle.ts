import puzzleModule from './generated/puzzle.mjs';
import {decode,type RawState} from '../cube-browser/bend-adapter';
import {type Snapshot} from '../cube-browser/shared';
import {module,type Data,type Turn} from './api';
const puzzle=module(puzzleModule);
export const solved=()=>puzzle.solved!();
export function applyTurn(state:Data,move:Turn):Data{
  if(!Number.isSafeInteger(move.family)||move.family<0||!Number.isSafeInteger(move.amount)||move.amount<0||move.amount>1000000||typeof move.reversed!=='boolean')throw new Error('invalid primitive');
  const result=puzzle.apply!({$:'Primitive',...move},state);if(result.$!=='AppliedMove')throw new Error('unsupported puzzle move');return result.state as Data;
}
export function snapshot(state:Data):Snapshot{return decode({...state,$:'State'} as RawState);}
export function execute(moves:Turn[]):Data{let state=solved();for(const move of moves)state=applyTurn(state,move);return state;}
