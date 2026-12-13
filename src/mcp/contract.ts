import {z} from 'zod';
const id = z.string().min(1);
const move = z.object({family:z.number().int(), amount:z.number().int(), reversed:z.boolean()});
const orbit = z.object({pieces:z.array(z.number().int()),orientation:z.array(z.number().int())});
export const sections = ['position','pieces','stickers','selection','view','playback','settings','editor'] as const;
export const maxEvaluated = 256;
const write = {target:id, expected_revision:id, request_id:id};
export const inputs = {
  list_targets:z.object({kind:z.enum(['private','live']).optional()}).strict(),
  describe_puzzle:z.object({puzzle_id:id.optional()}).strict(),
  create_session:z.object({request_id:id,source:z.object({puzzle_id:id}).strict()}).strict(),
  apply_sequence:z.object({...write,expression:z.string(),bindings:z.array(z.object({name:z.string(),expression:z.string()}).strict()).optional()}).strict(),
  inspect_cube:z.object({target:id,sections:z.array(z.enum(sections)).optional(),orbit:id.optional(),piece:id.optional(),slot:z.number().int().nonnegative().optional(),sticker:id.optional()}).strict(),
  close_session:z.object(write).strict(),
  // read-only: every candidate starts from the same state, nothing is stored. exactly one of `puzzle` (optionally with `setup`) or `target`.
  evaluate_sequences:z.object({puzzle:id.optional(),setup:z.string().optional(),target:id.optional(),sequences:z.array(z.string()).min(1).max(maxEvaluated),filter:z.object({okOnly:z.boolean().optional(),solvedOnly:z.boolean().optional(),maxMovedPieces:z.number().int().nonnegative().optional()}).strict().optional()}).strict().refine(a=>(a.puzzle===undefined)!==(a.target===undefined)&&(a.target===undefined||a.setup===undefined),'give either puzzle (with optional setup) or target'),
};
export const errorSchema = z.object({code:z.enum(['unknown_id','invalid_input','invalid_sequence','blocked_turn','request_id_reused','revision_conflict','scratch_limit']),message:z.string(),revision:id.optional(),index:z.number().int().nonnegative().optional(),move:move.optional(),reason:z.string().optional(),diagnostics:z.array(z.object({code:z.string(),category:z.string(),message:z.string(),owner:z.string(),start:z.number().int(),end:z.number().int(),incomplete:z.boolean()})).optional()}).strict();
const target = {target:id,workspace_id:id,puzzle_id:id,active_entry_id:z.null(),revision:id};
const simplifyMode = z.enum(["keep-rotations", "drop-rotations"]).nullable();
const simplifyModeInput = z.union([simplifyMode, z.boolean()]);
const simplifySetting = z.codec(simplifyModeInput, simplifyMode, {
 decode: value => value === true ? "keep-rotations" : value === false ? null : value,
 encode: value => value,
});
export const settings = z.object({workspace:z.object({name:z.string(),background:z.string(),default_view:id,primitives:z.array(z.object({symbol:z.string(),move:z.string()}))}),editor:z.object({inverse:z.boolean(),simplify:simplifySetting,mirror:id.nullable(),analytics:z.boolean(),speed:z.number()})});
const puzzle = z.object({id,name:z.string(),orbits:z.array(z.object({id,slots:z.array(z.number().int()),pieces:z.array(id)})),views:z.array(z.object({id,label:z.string(),direction:z.array(z.number())})),legal_moves:z.array(z.object({id,description:z.string(),family:z.number().int(),amount:z.number().int(),order:z.number().optional()})),primitives:z.array(z.object({symbol:z.string(),move:z.string()})),mirror_planes:z.array(z.object({id,label:z.string()})),settings_schema:z.record(z.string(),z.unknown())});
export const results = {
 list_targets:z.object({targets:z.array(z.object({...target,label:z.string(),kind:z.literal('private'),access:z.literal('edit'),connection:z.literal('connected')})),next_cursor:z.null()}),
 describe_puzzle:z.object({puzzles:z.array(puzzle),next_cursor:z.null()}),
 create_session:z.object(target),
 apply_sequence:z.object({...target,receipt:z.object({request_id:id}),turns:z.number().int()}),
 close_session:z.object({target:id,closed:z.literal(true),receipt:z.object({request_id:id})}),
 evaluate_sequences:z.object({total:z.number().int().nonnegative(),matched:z.number().int().nonnegative(),results:z.array(z.object({index:z.number().int().nonnegative(),sequence:z.string(),ok:z.boolean(),error:z.string().optional(),turns:z.number().int().optional(),solved:z.boolean().optional(),movedPieces:z.number().int().optional(),cycles:z.array(z.object({orbit:z.string(),lengths:z.array(z.number().int())})).optional(),paths:z.array(z.object({orbit:z.string(),lengths:z.array(z.number().int())})).optional(),twists:z.number().int().optional(),flips:z.number().int().optional(),centerRotations:z.number().int().optional(),blockRotations:z.number().int().optional()}).strict())}).strict(),
 inspect_cube:z.object({...target,position:z.object({solved:z.boolean(),orbits:z.record(z.string(),orbit)}).optional(),pieces:z.array(z.object({id,orbit:id,slot:z.number().int(),orientation:z.number().int()})).optional(),stickers:z.array(z.object({id,piece_id:id,label:z.string(),color:z.string(),location:z.object({slot:z.number().int(),orientation:z.number().int(),face:z.string()})})).optional(),selection:z.object({piece:z.null(),sticker:z.null()}).optional(),view:z.object({camera_pose:z.array(z.number()),notation_frame:id,physical_rotation:z.null()}).optional(),playback:z.object({step:z.number().int(),length:z.number().int(),direction:z.literal(1),playing:z.literal(false),pending_turn:z.null()}).optional(),settings:settings.optional(),editor:z.object({expression:z.string(),bindings:z.array(z.object({name:z.string(),expression:z.string()})),diagnostics:z.array(z.unknown()),displayed_revision:id}).optional()}),
};
export type Tool = keyof typeof inputs;
export const outputs = Object.fromEntries(Object.entries(results).map(([name,schema])=>[name,z.object({contract_version:z.literal(1),result:schema.optional(),error:errorSchema.optional()}).strict()])) as unknown as Record<Tool,z.ZodType>;

// The live extension of the stdio contract: hosted `/mcp` publishes these on top of the private tools.
const liveWriteInputs={
 create_workspace:z.object({puzzle_id:id.max(200),name:z.string().optional(),open:z.boolean().optional(),request_id:id.max(200).optional()}).strict(),
 delete_workspace:z.object({target:id.max(200),request_id:id.max(200).optional()}).strict(),
 write_sequence:z.object({...write,destination:z.discriminatedUnion('kind',[z.object({kind:z.literal('draft')}).strict(),z.object({kind:z.literal('entry'),id}).strict(),z.object({kind:z.literal('new')}).strict()]),name:z.string().optional(),expression:z.string(),bindings:z.array(z.discriminatedUnion('kind',[z.object({kind:z.literal('local'),name:z.string(),expression:z.string()}).strict(),z.object({kind:z.literal('library'),alias:z.string(),entry_id:id}).strict()])).max(100).optional()}).strict(),
 open_sequence:z.object({...write,entry_id:id}).strict(),
 delete_sequence:z.object({...write,entry_id:id}).strict(),
 playback:z.object({...write,action:z.discriminatedUnion('kind',[z.object({kind:z.literal('seek'),step:z.number().int().nonnegative()}).strict(),z.object({kind:z.literal('step'),count:z.number().int().refine(n=>n!==0)}).strict(),z.object({kind:z.literal('play')}).strict(),z.object({kind:z.literal('pause')}).strict()])}).strict(),
 update_settings:z.object({...write,patch:z.object({workspace:settings.shape.workspace.partial().strict().optional(),editor:settings.shape.editor.extend({simplify:simplifyModeInput}).partial().strict().optional(),view:z.object({selection:z.object({piece:id.nullable(),sticker:id.nullable()}).strict()}).partial().strict().optional()}).strict()}).strict(),
};
const guideId = id.max(200);
const guideTarget = {target:guideId.optional()};
const guideWrite = {expected_revision:guideId.optional(),request_id:guideId};
export const guideInputs = {
 list_guides:z.object(guideTarget).strict(),
 read_guide:z.object({guide_id:guideId}).strict(),
 write_guide:z.object({...guideTarget,...guideWrite,guide_id:guideId.optional(),body:z.string(),open:z.boolean().optional()}).strict(),
 open_guide:z.object({guide_id:guideId,mode:z.enum(['read','edit']).optional()}).strict(),
 delete_guide:z.object({guide_id:guideId,...guideWrite}).strict(),
};
export const liveInputs={...inputs,...liveWriteInputs,...guideInputs,
 list_targets:z.object({kind:z.enum(['all','private','live']).optional()}).strict(),
 describe_puzzle:z.object({puzzle_id:id.optional(),target:id.optional()}).strict(),
 list_sequences:z.object({target:id,cursor:id.optional(),limit:z.number().int().min(1).max(500).optional()}).strict(),
 read_sequence:z.object({target:id,entry:z.discriminatedUnion('kind',[z.object({kind:z.literal('entry'),id}).strict(),z.object({kind:z.literal('draft')}).strict()])}).strict(),
};
