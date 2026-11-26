// Run explicitly only when reviewing new oracle fixtures; bun run check never regenerates them.
import {cube3x3x3} from 'cubing/puzzles';
const families = ['U','R','F','D','L','B','Uw','Rw','Fw','Dw','Lw','Bw','M','E','S','x','y','z'];
const puzzle = await cube3x3x3.kpuzzle();
await Bun.write(new URL('./puzzle-tables.json', import.meta.url), JSON.stringify(Object.fromEntries(families.map(name => [name, puzzle.moveToTransformation(name).transformationData])), null, 2) + '\n');
const algorithms = ['', ...families, 'R2', "R2'", "R U R' U'", '[R,U]', '[R:U]', "(R U)3'", 'x M Rw U2 E S y z'];
await Bun.write(new URL('./puzzle-fixtures.json', import.meta.url), JSON.stringify(algorithms.map(alg => ({alg, state: Object.fromEntries(Object.entries(puzzle.algToTransformation(alg).transformationData).map(([orbit, data]) => [orbit, {pieces: data.permutation, orientation: data.orientationDelta}]))})), null, 2) + '\n');
