// Registers every built-in puzzle definition so any entry point (browser or server codec) knows all puzzles.
import './puzzle3x3x2.ts';
import './puzzleSuper3x3.ts';
import './puzzleMixup3x3.ts';
import './cuboidCatalog.ts';
import './bandagedCatalog.ts';
export {getPuzzle, PUZZLES} from './puzzles.ts';
